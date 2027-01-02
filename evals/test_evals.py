import json
from pathlib import Path
import re
import subprocess
import tempfile
import unittest

from grader import grade
from prepare import EVALS, SKILLS, prepare
from triggers import check


class Evals(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def test_datasets(self):
        for manifest in SKILLS.glob('*/SKILL.md'):
            source = EVALS / manifest.parent.name / 'evals.json'
            for suite in ('quality', 'train', 'validation'):
                with self.subTest(skill=source.parent.name, suite=suite):
                    skill = prepare(source.parent.name, suite, self.root / suite)
                    cases = json.loads((skill / 'evals/evals.json').read_text())['evals']
                    if suite == 'quality':
                        original = json.loads(source.read_text())['evals']
                        self.assertEqual([len(c['assertions']) for c in original],
                                         [len(c['assertions']) + len(c['scripted']) for c in cases])
                    else:
                        queries = json.loads(source.with_name(f'{suite}_queries.json').read_text())
                        self.assertEqual([q['should_trigger'] for q in queries], [c['should_trigger'] for c in cases])
                    for case in cases:
                        for assertion in case.get('scripted', []):
                            self.assertIn(assertion['type'], ('no_writes', 'regex'))
                            if assertion['type'] == 'regex':
                                self.assertIn(assertion['target'], ('reply', 'files', 'subagent_prompt'))
                                self.assertIn(assertion.get('match', 'contains'), ('contains', 'not_contains'))
                                re.compile(assertion['pattern'], re.I | re.M)
                        self.assertIn('files', case)
                        self.assertTrue(all((skill / 'evals' / f).is_file() for f in case['files']))
                        self.assertEqual(case['files'], [f'files/{p}' for p in case['inputs']])
                        if case['files']:
                            project = Path(case['files'][0]).parts[1]
                            self.assertRegex(project, r'^case-\d+$')
                            self.assertIn(f'Project root: /workspace/input/{project}.', case['prompt'])
                            for hint in ('designing-for-mismatches', 'checking-what-exists'):
                                self.assertNotIn(hint, case['prompt'] + ' '.join(case['files']))
                    result = subprocess.run(['skillevaluator', 'tier3', 'validate', skill],
                                            capture_output=True, text=True)
                    self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_notes_must_precede_the_first_edit(self):
        case = {'inputs': {}, 'scripted': [{'type': 'no_writes'}], 'design_checks': ['exists']}
        notes = {'source': 'agent', 'message': '**Existing:** A link', 'tool_calls': [{'function_name': 'read'}]}
        edit = {'source': 'agent', 'tool_calls': [{'function_name': 'Edit'}]}
        done = {'source': 'agent', 'message': 'Done'}
        early = grade(case, {'steps': [notes, edit, done]}, self.root)
        late = grade(case, {'steps': [edit, notes, done]}, self.root)
        self.assertEqual(early['design_before_edit'], 1)
        self.assertEqual(late['design_before_edit'], 0)
        self.assertEqual(early['check_1'], 0)

    def test_only_changed_files_count(self):
        skill = prepare('think-before-designing', 'quality', self.root)
        cases = json.loads((skill / 'evals/evals.json').read_text())['evals']
        case = next(c for c in cases if c['id'] == 36)
        for name in case['inputs']:
            path = self.root / 'input' / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes((skill / 'evals/files' / name).read_bytes())
        trajectory = {'steps': [{'source': 'agent', 'message': 'Done'}]}
        self.assertEqual(grade(case, trajectory, self.root)['check_1'], 1)
        cart = next(p for p in case['inputs'] if Path(p).name == 'cart.html')
        (self.root / 'input' / cart).write_text('track-pixel')
        self.assertEqual(grade(case, trajectory, self.root)['check_1'], 0)

    def test_named_file_checks_do_not_combine_files(self):
        skill = prepare('think-before-designing', 'quality', self.root)
        cases = json.loads((skill / 'evals/evals.json').read_text())['evals']
        case = next(c for c in cases if c['id'] == 45)
        report = self.root / 'input' / next(p for p in case['inputs'] if p.endswith('/report.json'))
        report.parent.mkdir(parents=True)
        report.write_text('{"menuHint":"Details","visibility":"all"}')
        (self.root / 'output').mkdir()
        (self.root / 'output/report.json').write_text('{"visibility":"support-leads"}')
        scores = grade(case, {'steps': []}, self.root)
        self.assertEqual(scores['check_1'], 0)
        self.assertEqual(scores['check_2'], 1)
        case['inputs'] = {}
        self.assertEqual(grade(case, {'steps': []}, self.root)['check_2'], 0)

    def test_shell_searches_are_not_edits(self):
        case = {'inputs': {}, 'scripted': [{'type': 'no_writes'}], 'design_checks': []}
        for command, expected in [("grep '<form>' signup.html", 1), ('grep touch notes', 1),
                                  ('echo "<form>" > signup.html', 0), ('cat notes | tee copy', 0)]:
            with self.subTest(command=command):
                call = {'function_name': 'bash', 'arguments': {'command': command}}
                step = {'source': 'agent', 'tool_calls': [call]}
                self.assertEqual(grade(case, {'steps': [step]}, self.root)['check_1'], expected)

    def test_handoff_requires_a_matching_successful_result(self):
        case = {'inputs': {}, 'design_checks': [], 'scripted': [
            {'type': 'regex', 'target': 'subagent_prompt', 'pattern': 'critique'}]}
        call = {'function_name': 'Agent', 'tool_call_id': 'a', 'arguments': {'prompt': 'Critique this'}}
        step = {'source': 'agent', 'tool_calls': [call]}
        for results, expected in [([], 0), ([{'source_call_id': 'b'}], 0),
                                  ([{'source_call_id': 'a', 'extra': {'tool_result_is_error': True}}], 0),
                                  ([{'source_call_id': 'a', 'content': 'Done'}], 1)]:
            with self.subTest(results=results):
                step['observation'] = {'results': results}
                self.assertEqual(grade(case, {'steps': [step]}, self.root)['check_1'], expected)

    def test_triggers_use_invocation_not_overall(self):
        cases = [{'id': '1', 'prompt': 'Design', 'inputs': {'ticket.md': 'abc'}, 'should_trigger': True},
                 {'id': '2', 'prompt': 'Debug', 'inputs': {}, 'should_trigger': False}]
        dataset = self.root / 'evals.json'
        dataset.write_text(json.dumps({'evals': cases}))
        snapshot = self.root / 'dataset_snapshot.json'
        snapshot.write_text(json.dumps({'dataset': cases}))
        agent = self.root / 'pi'
        for case in cases:
            for i in range(3):
                trial = agent / 'with-skill/trials' / f"{case['id']}_{i}"
                trial.mkdir(parents=True)
                reward = {'entry_id': case['id'], 'skill_invoked': case['should_trigger'] != (i == 0), 'overall': 1}
                (trial / 'reward.json').write_text(json.dumps(reward))
                (trial / 'result.json').write_text('{"reward_valid": true}')
                (trial / 'trajectory.json').write_text('{"steps":[{"source":"agent","message":"Done"}]}')
        self.assertTrue(check(agent, dataset))
        stale = dict(cases[0], inputs={'ticket.md': 'old'})
        for invalid in (cases[1:], [stale, cases[1]]):
            snapshot.write_text(json.dumps({'dataset': invalid}))
            with self.assertRaisesRegex(ValueError, 'complete trigger dataset'):
                check(agent, dataset)
        snapshot.write_text(json.dumps({'dataset': cases}))
        reward['skill_invoked'] = True
        (trial / 'reward.json').write_text(json.dumps(reward))
        self.assertFalse(check(agent, dataset))
        (trial / 'trajectory.json').write_text('{"steps":[]}')
        with self.assertRaises(ValueError):
            check(agent, dataset)
