# Evals

A harness that runs each skill's output evals against several agent clients, grades the runs, and reports the results per client.

The cases stay in each skill's `evals/evals.json`, in the [agentskills.io format](https://agentskills.io/skill-creation/evaluating-skills). The harness in `harness/` runs them. It needs Python 3.10 or later and no other packages.

## Run

Run from a login shell, so the client programs are on your `PATH`:

```bash
python3 evals/harness/run.py think-before-designing --clients claude,pi,copilot,codex --arms none,skill --runs 3
python3 evals/harness/grade.py ../slow-down-design-workspace/harness/think-before-designing/iteration-1
python3 evals/harness/report.py ../slow-down-design-workspace/harness/think-before-designing/iteration-1
```

`run.py` prints one line per finished run. It skips runs that already finished, so you can stop it and run the same command again with `--iteration N` to carry on. Use `--cases 1,4` to run a few cases, and `--model pi=github-copilot/gpt-6.2-sol` to change a client's model.

Every run uses the account you are signed in with on that client, and the judge uses your GitHub Copilot account. Start with one case and one run to check the cost.

## Arms

| Arm | What the agent gets |
| --- | --- |
| `none` | No plugin |
| `skill` | The plugin from the working tree |
| `control` | No plugin, and the skill's `control_instruction` added to the prompt, so a one-line instruction can be told apart from the skill |
| `previous` | The plugin at the latest tag, or at `--previous-ref` |

## Clients

| Client | How the plugin loads | Isolation |
| --- | --- | --- |
| Claude Code | `--plugin-dir`, with hooks | No user settings, memory, CLAUDE.md or MCP servers |
| Pi | `--skill` for each skill | No user skills, extensions, context files or sessions |
| GitHub Copilot CLI | `--plugin-dir`, with commands | An empty `COPILOT_HOME` for each run |
| Codex | Skills copied into an empty `CODEX_HOME` | Only the sign-in file is copied in, and deleted after the run |

Each run starts in a new folder outside any git repository, with only the case's input files. The plugin copy leaves out every `evals` folder, so the agent cannot read the assertions.

Codex can still read files elsewhere on the computer through its shell. Its runs are the least isolated.

## Assertions

An assertion is a plain string or an object with a `type`:

- A **string** is graded by an LLM judge. The judge runs through GitHub Copilot CLI on a model from a third family (`gemini-4-argon` by default), so it never grades its own family's work. It sees the prompt, the agent's text and actions in order, and the files it changed, each with its changes from the original. It does not see the arm, the client, or any file outside the run folder, such as the skill itself. A PASS needs quoted evidence, and the judge can answer UNKNOWN, which counts as a fail and is reported.
- An **object** is graded by a script, which is free and gives the same answer every time. Prefer one whenever a property can be checked mechanically.

| `type` | Passes when | Fields |
| --- | --- | --- |
| `regex` | The pattern is found, or with `"match": "not_contains"`, not found | `pattern`, `target` (`texts`, `reply` or `files`), `match` |
| `before_first_write` | The pattern appears in the agent's text before its first file edit | `pattern` |
| `no_writes` | The agent changed no files | |
| `skill_loaded` | The agent read the skill's `SKILL.md` or called it | `skill` (default: this skill) |

Give each object a `text` that says what it checks in plain words, for example:

```json
{"type": "before_first_write", "pattern": "^\\**Options", "text": "The options appear before the first edit"}
```

Judge answers are cached in the iteration folder, so running `grade.py` again after changing a scripted check makes no new judge calls.

## Results

`report.py` writes `benchmark.json` and `report.md` into the iteration folder. It reports each client on its own, never pooled. Two arms are compared case by case, with a 95% interval from resampling cases, because runs and assertions within one case are not independent. It also lists assertions that passed, or failed, in every run of every arm, since they tell the arms nothing.

`report.py --publish` copies the report to `evals/results/<date>-<skill>-<iteration>.md` and the graded rows to `evals/results/data/`. Publish results you want to cite. Run folders, transcripts and judge caches stay in the workspace, which is not committed.

## Judge calibration

`calibrate.py` checks the judge against human labels:

```bash
python3 evals/harness/calibrate.py sample <graded iteration>... --out ../slow-down-design-workspace/harness/calibration-1
python3 evals/harness/calibrate.py second ../slow-down-design-workspace/harness/calibration-1 --model claude-opus-5.5 --model-for claude=gpt-6.2-sol
python3 evals/harness/calibrate.py score ../slow-down-design-workspace/harness/calibration-1/key.json labels.json
```

`sample` picks about 100 judge verdicts, half PASS and half FAIL, spread across skills, clients and arms. `second` has a judge from another family grade the same runs, using a different model for any client from that family, and picks the statements to label: every one where the two judges disagree, plus a random sample of the ones where they agree. `score` weights that sample to stand for all the agreements, and reports how often each judge catches a failure and passes good work, and Cohen's kappa.

## Tests

```bash
python3 -m unittest discover evals/harness
```

The tests check the client parsers, the scripted checks and the statistics without calling any model.
