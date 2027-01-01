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

Slow Down Design provides three skills. It doesn’t add `/slow-design` commands, reminders or edit blocking. Nothing runs on install or enable. During a task, the skills may read project files, use network tools or delegate a critique. If you opt into code sketches, the agent may edit files and run Git commands to manage temporary worktrees.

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

## Design decisions this turn

The full plugin for Claude Code, OpenCode and Pi asks the agent to end its reply with a short list of material design choices settled in that turn, including choices you made together. It covers plans and specs written in chat too. If nothing was settled, there's no section.

This is guidance, not an output check. Codex, the Claude skills-only edition and other clients get it when they load `think-before-designing`, not on every prompt. The ranked [silent decisions report](skills/report-silent-decisions) is still separate: ask for it when you want to review the agent's choices, or use it before a commit or pull request.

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
- Codex and Antigravity CLI don't provide the wait flow described above. Installs through the skills CLI only copy the skills, not the plugin.
