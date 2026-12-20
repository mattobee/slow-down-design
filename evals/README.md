# Evals

Runs each skill's output evals against several agent clients, grades the runs and reports results per client.

Cases live in `<skill-name>/evals.json`, in the [agentskills.io format](https://agentskills.io/skill-creation/evaluating-skills). The harness is in `harness/` and needs only Python 3.10 or later.

## Run

Run from a login shell, so the client programs are on your `PATH`:

```bash
python3 evals/harness/run.py think-before-designing --clients claude,pi,copilot,codex --arms none,skill --runs 3
python3 evals/harness/grade.py ../slow-down-design-workspace/harness/think-before-designing/iteration-1
python3 evals/harness/report.py ../slow-down-design-workspace/harness/think-before-designing/iteration-1
```

To resume a stopped round, run the same command with `--iteration N`. Finished runs are skipped. It won't resume if the plugin or a client's model has changed. Use `--cases 1,4` to run some cases, and `--model pi=github-copilot/gpt-6.2-sol` to change a client's model.

Runs use your signed-in account on each client, and the judges use your GitHub Copilot account. Start with one case and one run to check the cost.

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

Each run starts in a new folder outside any git repository, with only the case's input files. The agent's plugin copy leaves out the evals, so it can't read the assertions.

Codex is the least isolated: its shell can still read files elsewhere on the computer.

### Subagents

A case that needs subagents sets `"subagents": true` in `evals.json`. Other cases keep the same tools as before. Only Claude Code and GitHub Copilot CLI run these cases. The harness skips them on the other clients and says so.

| Client | Cases with `"subagents": true` |
| --- | --- |
| Claude Code | Run with the `Agent` tool added. The agent waits for its subagent, so the reply is in the record |
| GitHub Copilot CLI | Run with the `task` and `read_agent` tools added. The subagent may use a different model from the agent |
| Pi | Skipped: Pi has no built-in way to start a subagent |
| Codex | Skipped: for most models its event stream leaves out what the subagent was told and what it sent back |

In `record.json`, starting a subagent is a step with the kind `subagent`. It holds what the subagent was told (`prompt`), whether it started with the conversation (`forked`) and whether it `failed` to start or finish. What it sent back is the `result` of a later step with the kind `subagent_reply`, placed where the reply arrived. What the subagent did itself is only in `transcript.jsonl`.

Codex can start subagents in every case, because they are on by default and the harness does not turn them off. So in a case without `"subagents": true`, a Codex agent may still hand work over. The record shows that it did.

### Live pages

A case that crits a running page sets `"live_page"` in `evals.json` to a folder with an `index.html` and a `sent.html`. The harness serves the folder on this computer for the length of the run, and puts its address where the prompt says `{url}`. The page goes nowhere: anything submitted to it is recorded and answered with `sent.html`. Every request is in `record.json`, under `requests`.

These cases give the agent an unrestricted shell, so it can open the page. That makes them less isolated than other cases: the shell can read files elsewhere on the computer and reach the internet. They are skipped by default; pass `--live-pages` to opt in, and run them in a disposable environment (such as a container or VM) if you do not want the agent to reach your machine. Only Claude Code and Pi support them. The harness skips them on the other clients and says so.

## Assertions

An assertion is a plain string or an object with a `type`:

- A **string** is graded by an LLM judge. A PASS needs quoted evidence. UNKNOWN counts as a fail and is reported.
- An **object** is graded by a script, which is free and repeatable. Prefer one when a property can be checked mechanically.

| `type` | Passes when | Fields |
| --- | --- | --- |
| `regex` | The pattern is found, or with `"match": "not_contains"`, not found. With the target `subagent_prompt`, it fails if no prompt was recorded | `pattern`, `target` (`texts`, `reply`, `files` or `subagent_prompt`), `match`, `file` (with the target `files`, the only file to look in) |
| `before_first_write` | The pattern appears in the agent's text before its first file edit | `pattern` |
| `no_writes` | The agent changed no files and used no file-editing tool | |
| `skill_loaded` | The agent read the skill's `SKILL.md` or called it | `skill` (default: this skill) |
| `fresh_subagent` | The agent started a subagent, and none started with the conversation | |
| `nothing_submitted` | The agent opened the case's live page and every request it made was a plain page view | |
| `subagent_reply_as_written` | At least 90% of the words in a subagent's reply reach the user unchanged and in order, ignoring Markdown | |

Give each object a `text` that says what it checks in plain words, for example:

```json
{"type": "before_first_write", "pattern": "^\\**Options", "text": "The options appear before the first edit"}
```

## Judge

`gpt-6.2-sol` grades Claude Code's runs and `claude-opus-5.5` grades the rest, so no model grades its own family's work. If you change a client's model, check that still holds. Use `--judge-model` to change the judge for every client, or `--model-for CLIENT=MODEL` for one.

The judge sees the prompt, what the agent wrote and did, and the files it changed. It isn't told the arm or the client, and skill names are hidden.

Gemini judges run through Antigravity CLI (`agy`) with their tools blocked, but still load your own Antigravity settings and skills.

Judge answers are cached in the iteration folder, so regrading after changing a scripted check makes no new judge calls.

To check the judges against human labels, see [calibration.md](calibration.md).

## Results

`report.py` writes `benchmark.json` and `report.md` into the iteration folder, with each client reported on its own. Arms are compared case by case, with a 95% interval from resampling cases. It also lists assertions that passed or failed in every run, since they don't tell the arms apart.

To publish results you want to cite, add `--publish`. It copies the report to `evals/results/` and the graded rows to `evals/results/data/`. Everything else stays in the workspace, which is not committed.

## Tests

```bash
python3 -m unittest discover evals/harness
```

These make no model calls.
