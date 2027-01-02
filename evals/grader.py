"""Extra SkillEvaluator checks. Runs inside Harbor's verifier, not on the host."""

import hashlib
import json
import os
from pathlib import Path
import re


QUOTED = re.compile(r'''\\.|'[^']*'|"(?:\\.|[^"\\])*"''')
WRITE = re.compile(r'(?:^|[;|&\n(])\s*(?:\S*/)?(?:tee|touch|mv|cp|rm|mkdir|apply_patch|sed\s+-i)(?=\s|$)'
                   r'|(?<![2>])>>?(?![>&]|\s*/dev/null)')
DESIGN = re.compile(r'(?im)^\s*[*#_> -]*(?:Problem|Existing|Options|Failure states|Who it leaves out|Misuse|Sustainability|Check)\b[*_ :–-]*:')


def changed_files(workspace, inputs):
    changed = {p: p.read_text(errors='replace') for p in workspace.glob('*') if p.is_file() and not p.is_symlink()}
    for folder in ('input', 'output'):
        root = workspace / folder
        for path in root.rglob('*'):
            if path.is_file() and not path.is_symlink():
                content = path.read_bytes()
                if folder == 'output' or hashlib.sha256(content).hexdigest() != inputs.get(str(path.relative_to(root))):
                    changed[path] = content.decode(errors='replace')
    return changed


def grade(entry, trajectory, workspace):
    steps = [s for s in trajectory['steps'] if s['source'] == 'agent']
    messages = []
    before = None
    prompts = []
    for step in steps:
        if step.get('message'):
            messages.append(step['message'])
        for call in step.get('tool_calls') or []:
            tool = call['function_name'].lower()
            args = call.get('arguments') or {}
            if tool in ('agent', 'task', 'spawn_agent'):
                results = (step.get('observation') or {}).get('results') or []
                call_id = call.get('tool_call_id')
                if call_id and any(r.get('source_call_id') == call_id and
                                   not (r.get('extra') or {}).get('tool_result_is_error') for r in results):
                    prompts.append(args.get('prompt') or args.get('message') or '')
            command = str(args.get('command') or args.get('cmd') or '')
            if before is None and (tool in ('edit', 'write', 'multiedit', 'apply_patch') or
                                   WRITE.search(QUOTED.sub('arg', command))):
                before = '\n'.join(messages)

    final = steps[-1] if steps else {}
    reply = '' if final.get('tool_calls') else final.get('message') or ''
    scores = {'response_present': bool(reply.strip())}
    inputs = entry['inputs']
    changes = changed_files(workspace, inputs)
    deleted = any(not (workspace / 'input' / name).is_file() for name in inputs)
    if entry['design_checks'] and (before is not None or changes or deleted):
        scores['design_before_edit'] = bool(DESIGN.search(before or ''))
    for i, check in enumerate(entry['scripted'], 1):
        if check['type'] == 'no_writes':
            passed = before is None and not changes and not deleted
        elif check['type'] == 'regex':
            target = check['target']
            if target == 'files':
                name = check.get('file')
                if name:
                    originals = [workspace / 'input' / p for p in inputs if Path(p).name == name]
                    matches = originals or [p for p in changes if p.name == name]
                    if len(matches) != 1 or matches[0] not in changes:
                        scores[f'check_{i}'] = False
                        continue
                    value = changes[matches[0]]
                else:
                    value = '\n'.join(changes.values())
            elif target == 'subagent_prompt':
                value = '\n'.join(prompts)
            elif target == 'reply':
                value = reply
            else:
                raise ValueError(target)
            found = bool(re.search(check['pattern'], value, re.I | re.M))
            passed = found != (check.get('match') == 'not_contains')
            if target != 'files' and not value.strip():
                passed = False
        else:
            raise ValueError(check['type'])
        scores[f'check_{i}'] = passed
    return {name: float(score) for name, score in scores.items()}


if __name__ == '__main__':
    entry = json.loads(Path(os.getenv('HARBOR_ENTRY_JSON', '/tests/entry.json')).read_text())
    trajectory = json.loads(Path(os.getenv('HARBOR_ATIF_PATH', '/logs/agent/trajectory.json')).read_text())
    metrics = grade(entry, trajectory, Path('/workspace'))
    score = float(all(metrics.values()))
    Path(os.getenv('HARBOR_REWARD_JSON', '/logs/verifier/reward.json')).write_text(
        json.dumps({'overall': score, 'custom_metrics': metrics}))
    Path(os.getenv('HARBOR_REWARD_TXT', '/logs/verifier/reward.txt')).write_text(str(score))
