"""Stage one SkillEvaluator dataset outside the installed skill."""

import argparse
import hashlib
import json
from os.path import commonpath
from pathlib import Path
import shutil

EVALS = Path(__file__).resolve().parent
SKILLS = EVALS.parent / 'skills'


def prepare(skill, suite, destination):
    source = EVALS / skill
    if suite == 'quality':
        cases = json.loads((source / 'evals.json').read_text())['evals']
        for case in cases:
            assertions = case['assertions']
            case['design_checks'] = case.pop('checks', {}).get('applies', [])
            case['scripted'] = [a for a in assertions if isinstance(a, dict)]
            case['assertions'] = [a for a in assertions if isinstance(a, str)]
    else:
        queries = json.loads((source / f'{suite}_queries.json').read_text())
        cases = [dict(id=i, prompt=q['query'], should_trigger=q['should_trigger'], files=q.get('files', []),
                      expected_output='Respond to the request, asking for missing information if needed.')
                 for i, q in enumerate(queries, 1)]

    target = destination / skill
    shutil.copytree(SKILLS / skill, target)
    data = target / 'evals'
    data.mkdir()
    for index, case in enumerate(cases, 1):
        # Omitting files gives the agent every fixture in the dataset.
        files = case.get('files', [])
        case['files'] = []
        case['inputs'] = {}
        if not files:
            continue
        root = Path(commonpath([Path(f).parent for f in files]))
        # Fixture folders can name the design check we're testing.
        project = Path(f'case-{index}')
        case['prompt'] += f'\n\nProject root: /workspace/input/{project}.'
        for name in files:
            relative = Path(name).relative_to('files')
            if '..' in relative.parts or not (source / name).resolve().is_relative_to(source / 'files'):
                raise ValueError(name)
            local = Path(name).relative_to(root)
            case['prompt'] = case['prompt'].replace(name, str(local))
            staged = data / 'files' / project / local
            staged.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source / name, staged)
            case['files'].append(str(staged.relative_to(data)))
            case['inputs'][str(project / local)] = hashlib.sha256(staged.read_bytes()).hexdigest()
    if suite == 'quality':
        shutil.copyfile(EVALS / 'grader.py', data / 'grader.py')
        (data / 'config.yml').write_text('schema_version: 1\ngrading:\n  mode: default_plus_custom\n')
    (data / 'evals.json').write_text(json.dumps({'skill_name': skill, 'evals': cases}, indent=2))
    return target


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('skill', choices=[p.name for p in SKILLS.glob('*') if p.is_dir()])
    parser.add_argument('suite', choices=['quality', 'train', 'validation'])
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    print(prepare(args.skill, args.suite, args.destination))
