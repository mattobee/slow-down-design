# AGENTS.md

Instructions for agents working on this repository.

## Project

Slow Down Design is a collection of agent skills, packaged as a plugin that installs in many coding agents. The repository is its own marketplace.

## Layout

- `skills/<skill-name>/SKILL.md`: one directory per skill, following the [Agent Skills](https://agentskills.io) specification.
- `plugin.json`: the portable [Agent Plugins](https://agent-plugins.org) manifest. Only the fields the spec allows.
- `com.anthropic.claude-code/`, `com.openai.codex/`: parts for one client only (the `/slow-design` skill and the hook files), in client extension directories as the Agent Plugins spec requires. Each client's manifest points to them.
- `hooks.json`: portable [Agent Plugins](https://agent-plugins.org) 1.1.0 hooks, for any client that supports them.
- `scripts/slow-design-mode.sh`: the slow design mode hook, shared by `hooks.json`, Claude Code and Codex.
- `.claude-plugin/`, `.codex-plugin/`, `.github/plugin/`, `.agents/plugins/`: manifests and marketplaces for individual agents.

## Skills

- The `name` in a skill's frontmatter must match its directory name: lowercase letters, numbers and single hyphens.
- The `description` says what the skill does and when to use it. Agents use it to decide whether to load the skill.
- Keep each skill self-contained. Put supporting files inside the skill's own directory.
- Every skill in `skills/` must be listed in the top-level `README.md`, with a link to its directory. Add, rename or remove the README entry in the same commit as the skill.
- Trigger evals live in `skills/<skill-name>/evals/train_queries.json` and `validation_queries.json`, in the format from [Optimizing skill descriptions](https://agentskills.io/skill-creation/optimizing-descriptions). Run each query 3 times. Tune the description against train failures only. A description passes when at least 80% of validation queries pass and no more than 10% of should-not-trigger queries fire.
- Output-quality evals live in `skills/<skill-name>/evals/evals.json`, with any input files under `evals/files/`, in the format from [Evaluating skill output quality](https://agentskills.io/skill-creation/evaluating-skills).

## Manifests

The plugin's name, version and description appear in several files. When you change one, change them all:

- `plugin.json`
- `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`
- `.codex-plugin/plugin.json`
- `.github/plugin/plugin.json` and `.github/plugin/marketplace.json`

## Versioning

The version follows [Semantic Versioning](https://semver.org) and is set by the commits since the last release:

- `feat` bumps the minor version (0.1.0 to 0.2.0).
- `fix` bumps the patch version (0.1.0 to 0.1.1).
- A breaking change bumps the major version, or the minor version while the version is below 1.0.0.
- Other types do not change the version.

Bump the version in every manifest listed above, in the same commit.

## Checks

Run these before committing. Each prints nothing but `plugin.json valid` and a single version line when everything is fine:

```bash
# Every JSON file parses
for f in $(git ls-files '*.json'); do python3 -m json.tool "$f" >/dev/null || echo "invalid JSON: $f"; done

# plugin.json matches the Agent Plugins schema
# shortcut: 1.1.0 is not on agent-plugins.org yet, so read the schemas from the spec repo until it is
s=https://raw.githubusercontent.com/agentplugins/agent-plugins-spec/main/schemas/1.1.0
curl -s $s/plugin.schema.json | npx -y ajv-cli@5 validate --spec=draft2020 -s /dev/stdin -d plugin.json
curl -s $s/hooks.schema.json | npx -y ajv-cli@5 validate --spec=draft2020 -s /dev/stdin -d hooks.json

# Every manifest has the same version
grep -h '"version"' $(git ls-files '*.json') | sort -u

# Every skill is linked from the README
find skills -mindepth 1 -maxdepth 1 -type d 2>/dev/null | while read -r d; do grep -q "($d" README.md || echo "missing from README: $d"; done
```

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):

```text
<type>(<optional scope>): <summary>

<optional body>
```

- Types: `feat`, `fix`, `docs`, `refactor`, `test`, `ci`, `chore`.
- Use the skill name as the scope when a change touches one skill, for example `feat(skill-name): add references`.
- Write the summary in the imperative mood, in lower case, with no full stop, and keep it under about 50 characters.
- Add a body only when the reason for the change is not obvious from the diff.
- Mark breaking changes with `!` after the type or scope, and explain them in a `BREAKING CHANGE:` footer.

Pull requests are squash-merged, and the PR title becomes the commit subject on `main`. So the PR title must also follow Conventional Commits, for example `feat(skill-name): add references`. The PR description stays in plain language.
