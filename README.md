<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/logo-dark.svg">
  <img src=".github/logo-light.svg" alt="" width="251">
</picture>

# Slow Down Design

Agent skills to help you slow down and think. They follow the [Agent Skills](https://agentskills.io) format, so they work in any agent that supports it.

## Skills

- [think-before-designing](skills/think-before-designing): before designing something new (in a plan, spec or code), picks which of seven angles apply: the problem and who has it, what already exists, other ways to solve it, how it fails, who can't use it, how it could be misused, and what success looks like.
- [report-silent-decisions](skills/report-silent-decisions): lists the decisions the agent made without asking you, ranked by what they'll cost to change later.
- [critique-design](skills/critique-design): on request, crits a design, screen, flow or spec against who it's for and what it should help them do: what works, what gets in the way, and what only testing could tell you. Changes nothing.

## Install

### Antigravity CLI

Replaces Gemini CLI.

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

### Pi

```bash
pi install npm:@mattobee/slow-design
```

Or from GitHub: `pi install git:github.com/mattobee/slow-down-design`.

### Cursor, VS Code, Kiro and other Agent Plugins clients

This repo is an [Agent Plugins](https://agent-plugins.org) package, so any [compatible client](https://agent-plugins.org/compatible-clients) can install it from `https://github.com/mattobee/slow-down-design`. Setup docs: [Cursor](https://cursor.com/docs/plugins), [VS Code](https://code.visualstudio.com/docs/agent-customization/agent-plugins) and [Kiro](https://kiro.dev/docs/powers/).

### Other agents (OpenCode, Windsurf and more)

Use the [skills CLI](https://skills.sh) to install the skills only:

```bash
npx skills add mattobee/slow-down-design
```

Use `--agent` to pick an agent, and `--global` to install for your user instead of the current project.

## Making the agent wait

By default, the skills load when the agent thinks they apply and only pause on choices that are hard to reverse.

Run `/slow-design wait` to make the agent wait every time. Before designing something new, it runs the think-before-designing skill, shows you what it wrote for each angle, and waits for you to agree or change something before it makes anything. If it's running unattended, it takes its recommended options and carries on. Run `/slow-design auto` to return to the default, or `/slow-design` on its own to check the current setting.

Support varies by client:

- Pi and Claude Code remind the agent on every prompt. Pi shows wait mode in its status bar automatically. Claude Code offers to add `[SLOW DESIGN]` to its status line the first time you turn wait mode on, and also accepts `slow design wait` or `slow design auto` as a prompt.
- GitHub Copilot CLI doesn't remind the agent on every prompt, so in a long session it may stop waiting. Run `/slow-design wait` again to remind it.
- Codex and Antigravity CLI don't support wait mode yet (Codex doesn't load the plugin hook). Installs through the skills CLI only copy the skills, not the plugin.
