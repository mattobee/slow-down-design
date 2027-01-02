# AGENTS.md

Instructions for agents working on this repository.

## Project

Slow Down Design is a collection of agent skills, packaged as a plugin that installs in many coding agents. The repository is its own marketplace.

When changing a skill or plugin behaviour, read [PRODUCT.md](PRODUCT.md).

## Layout

- `skills/<skill-name>/SKILL.md`: one directory per skill, following the [Agent Skills](https://agentskills.io) specification.
- `plugin.json`: the portable [Agent Plugins](https://agent-plugins.org) manifest. Only the fields the spec allows.
- `com.anthropic.claude-code/`, `com.openai.codex/`, `com.github.copilot/`: parts for one client only (the `/slow-design` skill or command, and the hook files), in client extension directories as the Agent Plugins spec requires. Claude Code and Codex find them through their own manifests. Copilot reads `com.github.copilot/commands/` on its own, because the root `plugin.json` follows the Agent Plugins spec.
- `ai.opencode/`: the OpenCode V2 plugin for the skills and `/slow-design wait|auto`, with its tests. Run them with `npm test`.
- `dev.pi/`: the Pi extension for `/slow-design wait|auto`, with its tests. Run them with `npm test`.
- `package.json`: the Pi package manifest, published to npm as `@mattobee/slow-design` so it appears in the [Pi package gallery](https://pi.dev/packages). Pi only reads it from the root, so it cannot go in `dev.pi/`. Its `files` list controls what gets published.
- `evals/`: each skill's evals in `evals/<skill-name>/`, kept out of `skills/` so they are not installed with the skills, and the harness that runs them against several agent clients. See `evals/README.md`.
- `scripts/slow-design-mode.sh`: the `/slow-design wait|auto` hook, shared by Claude Code and Codex. `npm test` covers it too.
- `scripts/slow-design-statusline.sh`: prints `[SLOW DESIGN]` for Claude Code's status line while the session is set to wait.
- `.claude-plugin/`, `.codex-plugin/`, `.github/plugin/`, `.agents/plugins/`: manifests and marketplaces for individual agents.

## Skills

- The `name` in a skill's frontmatter must match its directory name: lowercase letters, numbers and single hyphens.
- The `description` says what the skill does and when to use it. Agents use it to decide whether to load the skill.
- Keep each skill self-contained. Put supporting files inside the skill's own directory.
- Start a reference with a title and direct instructions. For a design check, use the parent table's wording as the title, put steps in order where it matters, then use `Write:` with the literal output labels and rules for when to include, omit or combine them. Keep definitions and useful examples where they're used. Don't repeat triggers or require extra reads. Give distinct procedures their own headings. For critique guides, keep any reporting exceptions with the steps rather than adding an output block.
- Trigger evals live in `evals/<skill-name>/train_queries.json` and `validation_queries.json`, in the format from [Optimizing skill descriptions](https://agentskills.io/skill-creation/optimizing-descriptions). A query may add `files`, the input files to put in the agent's folder, as in `evals.json`. Run each query 3 times. Tune the description against train failures only. A description passes when at least 80% of validation queries pass and no more than 10% of should-not-trigger queries fire.
- Output-quality evals live in `evals/<skill-name>/evals.json`, with any input files under `evals/<skill-name>/files/`, in the format from [Evaluating skill output quality](https://agentskills.io/skill-creation/evaluating-skills).
- Write each assertion so it makes sense without the others or the skill. Name what it refers to ("The line naming the design system component also says why it was picked", not "The same line says why"), and describe the skill's sections in plain words rather than by their headings.
- Run output-quality evals with the harness in `evals/`, which covers Claude Code, Pi, GitHub Copilot CLI and Codex. See `evals/README.md`. Prefer a scripted assertion (an object with a `type`) to a string whenever the property can be checked mechanically.
- `evals.json` may add three fields to the agentskills.io format: a top-level `control_instruction`, the one-line instruction for the control arm, a per-case `checks` (think-before-designing) listing which design checks apply, and a per-case `subagents`, set to `true` when the agent needs to be able to start subagents.

## README

- Every skill in `skills/` must be listed in the top-level `README.md`, with a link to its directory. Add, rename or remove the entry in the same commit as the skill.
- Keep each skill entry to one short sentence. Link to the skill's directory for details instead of listing its steps or angles.
- Describe shared behaviour (such as `/slow-design wait`) once in its own section, then note client differences briefly rather than repeating it under each install heading.
- Keep `Install` client-neutral: individual client sections in alphabetical order before the catch-all sections, install commands up front, and any client-specific optional config tucked into a `<details>` block.

## Manifests

The plugin's name and description appear in several files. When you change one, change them all:

- `plugin.json`
- `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`
- `.codex-plugin/plugin.json`
- `.github/plugin/plugin.json` and `.github/plugin/marketplace.json`
- `package.json`

Do not change the version by hand. If you add a manifest with a version, add it to `extra-files` in `release-please-config.json`.

## Versioning

The version follows [Semantic Versioning](https://semver.org) and is set by the commits on `main` since the last release:

- `feat` bumps the minor version (0.1.0 to 0.2.0).
- `fix` bumps the patch version (0.1.0 to 0.1.1).
- A breaking change bumps the major version, or the minor version while the version is below 1.0.0.
- `refine` bumps the patch version and is listed under "Refinements" in the changelog.
- Other types do not change the version.

[release-please](https://github.com/googleapis/release-please) keeps a release pull request open with the next version, the changelog and the version in every manifest. Merging it tags the release and publishes it on GitHub.

## Maintaining the Claude directory edition

Edit the canonical files in `skills/` first. Mirror changes to the three skill folders in `claude-directory/skills/` in the same commit, including new, renamed and deleted references. Copy changes to `assets/icon.png` and `LICENSE` to `claude-directory/.claude-plugin/icon.png` and `claude-directory/LICENSE`.

The directory edition has its own name and description so people can distinguish it from the full plugin. The existing release process updates its manifest version alongside the full plugin's.

Stage the copies, then run these from the repository root. The first should exit without output. The second requires Claude Code 2.1.305 or later and should report three skills and no other components. Neither installs the plugin or tests portal acceptance.

```sh
python3 scripts/check-claude-directory.py
claude plugin validate ./claude-directory --profile directory --strict
```

## Checks

Run these before committing. CI runs the same checks on every pull request (`.github/workflows/checks.yml`). Each prints nothing but `plugin.json valid` and a single version line when everything is fine:

```bash
# Every JSON file parses
for f in $(git ls-files '*.json'); do python3 -m json.tool "$f" >/dev/null || echo "invalid JSON: $f"; done

# plugin.json matches the Agent Plugins schema
for component in plugin hooks; do
  curl -fsS "https://agent-plugins.org/schemas/1.1.0/$component.schema.json" | npx -y ajv-cli@5 validate --spec=draft2020 -s /dev/stdin -d "$component.json"
done

# Manifest versions and plugin descriptions match
python3 scripts/check-versions.py

# The Pi extension and slow design script tests pass
npm test --silent >/dev/null 2>&1 || echo "Pi extension or slow design script tests failed"

# The eval harness tests pass
python3 -m unittest discover evals/harness >/dev/null 2>&1 || echo "eval harness tests failed"

# Every skill's frontmatter name matches its directory and its description fits in 1024 characters
python3 scripts/check-skill-frontmatter.py

# The Claude directory edition contains only the expected files and matches the canonical copies
python3 scripts/check-claude-directory.py

# Every skill is linked from the README
find skills -mindepth 1 -maxdepth 1 -type d 2>/dev/null | while read -r d; do grep -q "($d" README.md || echo "missing from README: $d"; done
```

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):

```text
<type>(<optional scope>): <summary>

<optional body>
```

- Types: `feat`, `fix`, `refine`, `docs`, `refactor`, `test`, `ci`, `chore`.
- Use `refine` when you improve the wording or structure of a skill or its description without adding a feature or fixing a bug, for example `refine(skill-name): shorten it`. Do not use `refactor` or `docs` for this, because they are left out of the changelog.
- Use the skill name as the scope when a change touches one skill, for example `feat(skill-name): add references`.
- Write the summary in the imperative mood, in lower case, with no full stop, and keep it under about 50 characters.
- Add a body only when the reason for the change is not obvious from the diff.
- Mark breaking changes with `!` after the type or scope, and explain them in a `BREAKING CHANGE:` footer.

Pull requests are squash-merged, and the PR title becomes the commit subject on `main`. So the PR title must also follow Conventional Commits, for example `feat(skill-name): add references`. The PR description stays in plain language.
