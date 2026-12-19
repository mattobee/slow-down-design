# Evals

A harness that runs each skill's output evals against several agent clients, grades the runs, and reports the results per client.

The cases live in `<skill-name>/evals.json` in this folder, in the [agentskills.io format](https://agentskills.io/skill-creation/evaluating-skills). The harness in `harness/` runs them. It needs Python 3.10 or later and no other packages.

## Run

Run from a login shell, so the client programs are on your `PATH`:

```bash
python3 evals/harness/run.py think-before-designing --clients claude,pi,copilot,codex --arms none,skill --runs 3
python3 evals/harness/grade.py ../slow-down-design-workspace/harness/think-before-designing/iteration-1
python3 evals/harness/report.py ../slow-down-design-workspace/harness/think-before-designing/iteration-1
```

`run.py` prints one line per finished run. It skips runs that already finished, so you can stop it and run the same command again with `--iteration N` to carry on. It refuses to carry on if the plugin or a client's model has changed since, so one result never mixes two versions. Use `--cases 1,4` to run a few cases, and `--model pi=github-copilot/gpt-6.2-sol` to change a client's model.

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

Each run starts in a new folder outside any git repository, with only the case's input files. The plugin copy leaves out every `evals` folder, so the agent can't read the assertions.

Codex can still read files elsewhere on the computer through its shell. Its runs are the least isolated.

## Assertions

An assertion is a plain string or an object with a `type`:

- A **string** is graded by an LLM judge. The judge never grades its own model family's work: `gpt-6.2-sol` grades Claude Code's runs and `claude-opus-5.5` grades the rest, both through GitHub Copilot CLI. If you run a client on a model from its judge's family, change the judge with `--judge-model`, or with `--model-for CLIENT=MODEL` for one client. Gemini judges run through Antigravity CLI (`agy`) with their tools blocked, but they still load your own Antigravity settings and skills. The judge sees the prompt, the agent's text and actions in order, and each file the agent changed, with a diff from the original. It doesn't see the arm, the client, or anything outside the run folder, such as the skill itself. The names of the plugin's skills are hidden in what the agent wrote. A PASS needs quoted evidence. The judge can also answer UNKNOWN, which counts as a fail and is reported.
- An **object** is graded by a script, which is free and gives the same answer every time. Prefer one whenever a property can be checked mechanically.

| `type` | Passes when | Fields |
| --- | --- | --- |
| `regex` | The pattern is found, or with `"match": "not_contains"`, not found | `pattern`, `target` (`texts`, `reply` or `files`), `match` |
| `before_first_write` | The pattern appears in the agent's text before its first file edit | `pattern` |
| `no_writes` | The agent changed no files and used no file-editing tool | |
| `skill_loaded` | The agent read the skill's `SKILL.md` or called it | `skill` (default: this skill) |

Give each object a `text` that says what it checks in plain words, for example:

```json
{"type": "before_first_write", "pattern": "^\\**Options", "text": "The options appear before the first edit"}
```

Judge answers are cached in the iteration folder, so running `grade.py` again after changing a scripted check makes no new judge calls.

## Results

`report.py` writes `benchmark.json` and `report.md` into the iteration folder. It reports each client on its own, never pooled. Two arms are compared case by case, with a 95% interval from resampling cases, because runs and assertions within one case are not independent. It also lists assertions that passed, or failed, in every run of every arm, since they don't tell the arms apart.

`report.py --publish` copies the report to `evals/results/<date>-<skill>-<iteration>.md` and the graded rows to `evals/results/data/`. Publish results you want to cite. Run folders, transcripts and judge caches stay in the workspace, which is not committed.

## Judge calibration

To check the judge against human labels, see [calibration.md](calibration.md).

## Tests

```bash
python3 -m unittest discover evals/harness
```

The tests check the client parsers, the scripted checks and the statistics without calling any model.
