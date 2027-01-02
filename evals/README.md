# Evals

We use [NVIDIA SkillEvaluator](https://github.com/NVIDIA/SkillEvaluator/tree/v1.5.0) to answer two questions. Does the agent use the skill when it should? Does it do better work with the skill than without it?

These runs test one skill at a time. They don't tell us whether a client installs the plugin, runs its hooks or handles `/slow-design` correctly.

## Set up

You'll need Python 3.12, Docker and access to models for the agent and the judge. Run these commands from the repository root. CI only checks the datasets and our grading code. It doesn't call a model.

```sh
python3.12 -m venv ../slow-design-evals
source ../slow-design-evals/bin/activate
python -m pip install -r evals/requirements.txt
python -m unittest discover evals
```

For an OpenAI-compatible gateway, set `SKILL_EVAL_LLM_API_KEY` in your environment. Use a scoped key and a URL the containers can reach. The gateway needs to support the agent's API too (Anthropic Messages for Claude Code). Pick a judge from a different model family. Don't assume a CLI subscription covers these calls.

```sh
export SKILL_EVAL_LLM_PROVIDER=openai-compatible
export SKILL_EVAL_LLM_BASE_URL='https://your-gateway.example/v1'
export SKILL_EVAL_LLM_MODEL='your-judge-model'
export LLM_JUDGE_MODEL="$SKILL_EVAL_LLM_MODEL"
export SKILL_EVAL_BEHAVIOR_FINAL_RESPONSE_LIMIT=24000
export SKILL_EVAL_BEHAVIOR_CHECK_BUDGET=48000
export SKILL_EVAL_ACCURACY_BUDGET=48000
export SKILL_EVAL_GOAL_ACCURACY_BUDGET=48000
agent=claude-code
model=your-agent-model
skill=think-before-designing
results="$PWD/../slow-design-results"
```

We tried Claude Code and Pi. For `agent=pi`, check that the gateway accepts the `store` parameter or drops it for models that don't support it. A rejected request can leave an empty response with a score.

## Does the skill improve the work?

`prepare.py` copies the skill and the selected dataset into a fresh directory. This keeps the test cases out of the plugin. Prepare a new copy after you change the skill or the evals.

```sh
quality=$(python evals/prepare.py "$skill" quality "$(mktemp -d)")
skillevaluator tier3 validate "$quality"
skillevaluator tier3 evaluate "$quality" --agents "$agent" --model "$model" \
  --case 46 --n-attempts 1 --results-dir "$results/quality"
```

That's one rail disruption case, with and without the skill. For a full comparison, remove `--case 46` and use `--n-attempts 3 --no-stop-on-pass`. Check the cost of a small run first.

Open `$results/quality/$skill/latest/report.html` and compare the quality measures and scripted checks the two sets of trials have in common. Don't compare the overall scores. Only the runs with the skill get scored on how well and how efficiently the agent used it. Look at the actual replies and edits before drawing conclusions. The judge can miss text sent alongside a tool call and only sees excerpts of long edits.

In each trial's `reward.json`, check `custom_metrics` separately. These don't change SkillEvaluator's overall score.

- `response_present` must be 1. Discard incomplete runs.
- `check_1`, `check_2` and so on follow the order of the scripted checks in the prepared case's `scripted` list. They check the final reply, subagent prompts, file contents or whether the agent edited anything.
- `design_before_edit` looks for a design heading before the first recognised edit when design checks apply. It doesn't judge the reasoning. Check `trajectory.json` for the order and substance of the notes, especially if a shell script wrote the files. File comparisons cover `/workspace/input`, `/workspace/output` and files directly in `/workspace`.

For critique cases 9 and 14, use an agent that can start subagents. Check the handoff and original reply yourself. If the record doesn't show whether the subagent got the conversation or what it wrote, mark that evidence as missing.

## Does the skill load when it should?

Start with `train`. Only use `validation` once you've finished tuning the description.

```sh
suite=train
queries=$(python evals/prepare.py "$skill" "$suite" "$(mktemp -d)")
skillevaluator tier3 evaluate "$queries" --agents "$agent" --model "$model" \
  --skip-baseline --n-attempts 3 --no-stop-on-pass --results-dir "$results/$suite" &&
python evals/triggers.py "$results/$suite/$skill/latest/$agent" "$queries/evals/evals.json"
```

`triggers.py` checks that the run covers the whole prepared dataset before comparing `skill_invoked` with the expected result. A query counts as a trigger if the skill loaded at least twice in three attempts. At least 80% of validation queries must pass and no more than 10% of negative queries may trigger. An agent can answer well without loading the skill, so don't use the overall score for this.

## Add a case

Keep the [output cases](https://agentskills.io/skill-creation/evaluating-skills) in `<skill>/evals.json` and the [trigger queries](https://agentskills.io/skill-creation/optimizing-descriptions) in `train_queries.json` and `validation_queries.json`. List any fixtures in `files`, relative to the skill's eval directory. Only those files go into the task.

Write each assertion so it makes sense on its own. Use a string for the judge, or a `regex` or `no_writes` object for a scripted check. Use `checks.applies` to flag cases where design notes should come before edits.

The reports in `results/` and the checked-in `benchmark.json` files came from the previous runner. Don't compare their scores with SkillEvaluator's.
