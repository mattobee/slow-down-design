"""Check a complete three-attempt SkillEvaluator trigger run for one agent."""

import argparse
import json
from pathlib import Path


def tasks(rows):
    return {str(q['id']): (q['prompt'], q['inputs'], q['should_trigger']) for q in rows}


def check(agent, dataset):
    cases = json.loads((agent.parent / 'dataset_snapshot.json').read_text())['dataset']
    queries = json.loads(dataset.read_text())['evals']
    expected = {str(q['id']): q['should_trigger'] for q in queries}
    if len(cases) != len(queries) or len(expected) != len(queries) or tasks(cases) != tasks(queries):
        raise ValueError('Run does not match the complete trigger dataset')
    votes = {key: [] for key in expected}
    for path in (agent / 'with-skill/trials').glob('*/reward.json'):
        reward = json.loads(path.read_text())
        result = json.loads(path.with_name('result.json').read_text())
        steps = json.loads(path.with_name('trajectory.json').read_text())['steps']
        invoked = reward.get('skill_invoked')
        if (result.get('exception_info') or not result.get('reward_valid') or type(invoked) is not bool
                or not steps or steps[-1]['source'] != 'agent' or not (steps[-1].get('message') or '').strip()
                or steps[-1].get('tool_calls')):
            raise ValueError(f'No reliable trigger result: {path}')
        votes[str(reward['entry_id'])].append(invoked)

    missed = extra = 0
    for key, want in expected.items():
        if len(votes[key]) != 3:
            raise ValueError(f'Query {key}: expected 3 trials, got {len(votes[key])}')
        count = sum(votes[key])
        if (count >= 2) != want:
            print(f'Query {key}: loaded {count}/3 times, expected {want}')
            missed += want
            extra += not want
    total = len(expected)
    negatives = total - sum(expected.values())
    passed = total - missed - extra
    print(f'{passed}/{total} queries passed. Triggered on {extra}/{negatives} negative queries.')
    return total > 0 and negatives > 0 and passed >= .8 * total and extra <= .1 * negatives


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('agent', type=Path, help='Agent directory under a retained run')
    parser.add_argument('dataset', type=Path, help='Prepared trigger evals.json')
    args = parser.parse_args()
    raise SystemExit(not check(args.agent, args.dataset))
