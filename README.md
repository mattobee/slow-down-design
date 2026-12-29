<a href="https://slowdown.design">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/logo-dark.svg">
    <img src=".github/logo-light.svg" alt="Slow Down Design" width="251">
  </picture>
</a>

# Slow Down Design

Agent skills for more thoughtful design. Question the idea before building, critique the result, and check what the agent decided.

The skills follow the [Agent Skills](https://agentskills.io) format and the [Agent Plugins](https://agent-plugins.org) standard, so they work in any agent that supports them.

## Skills

- [think-before-designing](skills/think-before-designing): thinks about the design from eight angles before making something new.
- [report-silent-decisions](skills/report-silent-decisions): lists the decisions the agent made without asking you, ranked by what they'll cost to change later, including before a commit or pull request.
- [critique-design](skills/critique-design): on request, crits a design, flow or spec against who it's for and what they're trying to do. Changes nothing.

The skills use `PRODUCT.md` for goals, users and constraints, `DESIGN.md` for patterns and standards, and `ACCESSIBILITY.md` for user needs, barriers, evidence and test gaps. `ACCESSIBILITY.md` can also name a target standard and conformance level, such as WCAG 2.2 Level AA. Put any of these at your project's root. If you don't have them, there's nothing to set up.

## Install

### Antigravity CLI

```bash
agy plugin install https://github.com/mattobee/slow-down-design
```

### Claude Code

```text
/plugin marketplace add mattobee/slow-down-design
/plugin install slow-design@slow-down-design
```

<details>
<summary>Optional settings (read permission and status line)</summary>

Outside auto mode, Claude Code asks before a skill reads its own files, because the plugin lives outside your project. Allow it for the session, or add this to `permissions.allow` in your settings:

```json
"Read(~/.claude/plugins/cache/slow-down-design/**)"
```

The first time you run `/slow-design wait`, Claude Code offers to show `[SLOW DESIGN]` in your status line. To add it yourself, put this in `~/.claude/settings.json` (if you already have a status line script, call this from yours and pass standard input through):

```json
"statusLine": {
  "type": "command",
  "command": "sh ~/.claude/plugins/marketplaces/slow-down-design/scripts/slow-design-statusline.sh"
}
```

</details>

### Codex

```bash
codex plugin marketplace add mattobee/slow-down-design
codex plugin add slow-design@slow-down-design
```

### GitHub Copilot CLI

```bash
copilot plugin marketplace add mattobee/slow-down-design
copilot plugin install slow-design@slow-down-design
```

### Hermes Agent

Direct Git install is blocked on the tested Hermes version. Hermes 1.1.2 reported `BLOCKED` with 32 findings when installing revision `60be665`. The direct-install findings haven't been cleared. Keep scanning on. If Hermes blocks the install or asks for confirmation, stop. Don't force it.

The [Hermes catalog admission check](https://hermesagent.com/docs/developer-guide/plugins/catalog-submission) is separate. It reported an `inline_shell_exec` caution at [lines 69–70 of the Claude directory validator at that revision](https://github.com/mattobee/slow-down-design/blob/60be665b61f690bcad29438e7e3313ca589738a8/scripts/check-claude-directory.py#L69-L70). Those lines define a regex that rejects shell directives, not a command the plugin runs. That explains the admission caution, not the 32 direct-install findings. Catalog review applies to the exact commit proposed for listing. This plugin isn't listed.

For reference, `--no-enable` keeps installation and enablement separate. Live installation, enablement and skill discovery haven't been verified:

```bash
hermes plugins install mattobee/slow-down-design --no-enable
```

Only if an install succeeds in future, enable the plugin and list plugins to check that `slow-design` is enabled:

```bash
hermes plugins enable slow-design
hermes plugins list
```

Ask Hermes to open `slow-design:think-before-designing` with `skill_view`. To open its bundled reference, ask for the same skill with `file_path` set to `references/ground.md`. If the skill doesn't show up after enabling the plugin, start a new Hermes session and try again.

Hermes gets the three skills only. There's no `/slow-design wait` or `/slow-design auto`, and the plugin doesn't add prompt reminders or block edits.

While working on a task, the skills can ask Hermes to read project files, use network tools to open a live design or look for feedback, or delegate a critique if those tools are available. If you opt in to sketching alternatives, the agent can edit files or create frames in a connected design tool. For code sketches it can also run Git commands to create and clean up temporary worktrees and branches, and apply the option you choose to your working branch if you ask. The plugin doesn't do any of that on install or enable. It adds no Hermes hooks, background jobs, telemetry, credential access or MCP servers.

### OpenCode

```bash
opencode plugin add @mattobee/slow-design
```

Requires OpenCode V2. Or from GitHub: `opencode plugin add github:mattobee/slow-down-design#main`.

### Pi

```bash
pi install npm:@mattobee/slow-design
```

Or from GitHub: `pi install git:github.com/mattobee/slow-down-design`.

### Other Agent Plugins clients (Cursor, VS Code, Kiro and more)

Any [compatible client](https://agent-plugins.org/compatible-clients) can install this repo from `https://github.com/mattobee/slow-down-design`. Setup docs: [Cursor](https://cursor.com/docs/plugins), [VS Code](https://code.visualstudio.com/docs/agent-customization/agent-plugins) and [Kiro](https://kiro.dev/docs/powers/).

### Other agents (Windsurf and more)

Use the [skills CLI](https://skills.sh) to install the skills only:

```bash
npx skills add mattobee/slow-down-design
```

Use `--agent` to pick an agent, and `--global` to install for your user instead of the current project.

## Making the agent wait

Run `/slow-design wait` to make the agent wait for you every time it designs something new. It uses [think-before-designing](skills/think-before-designing), shows you what it wrote for each angle, and waits for you to agree or change something before it makes anything. If no one can answer, the skill tells it to carry on where it can without making unresolved choices that could cause serious harm that's hard to undo.

- `/slow-design auto` returns to the default: the agent loads skills when it thinks they apply and only pauses on choices that are hard to reverse or could cause serious harm that's hard to undo.
- `/slow-design` on its own checks the current setting.

In wait mode, Claude Code, OpenCode and Pi remind the agent on every prompt. Once `think-before-designing` is loaded or attached in a turn, they block built-in file editing until you answer the client's question picker or your next reply reaches the agent. Shell commands aren't blocked.

By client:

- Claude Code skips the editing check in `dontAsk` mode or if neither `jq` nor `python3` is installed. It also accepts `slow design wait` and `slow design auto` as prompts and offers to add `[SLOW DESIGN]` to its status line the first time you turn wait mode on.
- OpenCode shows wait mode in the footer. Sessions where you turned it on keep wait mode and its editing check, even in unattended runs.
- Pi skips the editing check outside the interactive terminal UI and shows wait mode in its status bar.
- GitHub Copilot CLI doesn't remind the agent on every prompt, so in a long session it may stop waiting. Run `/slow-design wait` again to remind it.
- Codex and Antigravity CLI don't support wait mode yet (Codex doesn't load the plugin hook). Installs through the skills CLI only copy the skills, not the plugin.
