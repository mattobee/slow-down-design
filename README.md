<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/logo-dark.svg">
  <img src=".github/logo-light.svg" alt="" width="251">
</picture>

# Slow Down Design

Agent skills to help you slow down and think.

Skills live in `skills/<skill-name>/SKILL.md` and follow the [Agent Skills](https://agentskills.io) format, so they work in any agent that supports it.

## Skills

- [think-before-designing](skills/think-before-designing): before something new is designed, in a plan, spec or code, picks which of seven angles apply: what the problem is and who has it, what already exists, other ways to solve it, how it fails, who can't use it, how it could be misused, and what success looks like.
- [report-silent-decisions](skills/report-silent-decisions): lists the decisions an agent made without human involvement, ranked by what they will cost to change later.
- [critique-design](skills/critique-design): when you ask for a crit of a design, screen, flow or spec, judges it against who it is for and what it should help them do: what works, what gets in their way, and what only testing could tell you. It changes nothing.

## Install

### Claude Code

```text
/plugin marketplace add mattobee/slow-down-design
/plugin install slow-design@slow-down-design
```

By default the skills load on their own when the agent judges them useful, and only wait for you on choices that are hard to reverse. In Claude Code you can make the agent wait for you every time with `/slow-design wait`. Every prompt then reminds the agent to use the think-before-designing skill when designing something new, show you what it wrote for each angle, and wait for you to agree or change something before it makes anything. If the agent is running without you, it takes its recommended options and carries on instead. Go back to the default with `/slow-design auto`. Typing `slow design wait` or `slow design auto` as a prompt works too. Type `/slow-design` on its own to see the current setting.

The first time you set it to wait, Claude offers to show `[SLOW DESIGN]` in your status line whenever it's on. To add it yourself, put this in `~/.claude/settings.json`:

```json
"statusLine": {
  "type": "command",
  "command": "sh ~/.claude/plugins/marketplaces/slow-down-design/scripts/slow-design-statusline.sh"
}
```

Claude Code has one status line, so if you already have a script for it, call this one from your script and pass on its standard input.

Unless you use auto mode, Claude Code asks before the skill reads its own files, because the plugin is installed outside your project. Choose to allow reading from that folder for the session, or add this to the `permissions.allow` list in your settings so it doesn't ask again:

```json
"Read(~/.claude/plugins/cache/slow-down-design/**)"
```

### Codex

```bash
codex plugin marketplace add mattobee/slow-down-design
codex plugin add slow-design@slow-down-design
```

`/slow-design wait` is not available in Codex yet. Codex does not load the plugin's hook, so typing `slow design wait` does nothing. The skills work as normal.

### GitHub Copilot CLI

```bash
copilot plugin marketplace add mattobee/slow-down-design
copilot plugin install slow-design@slow-down-design
```

Make the agent wait for you for the rest of the session with `/slow-design wait`, and go back to the default with `/slow-design auto`. On wait, the agent uses the think-before-designing skill when designing something new, shows you what it wrote for each angle, and waits for you to agree or change something before it makes anything. If the agent is running without you, it takes its recommended options and carries on instead. Unlike in Claude Code, the agent is not reminded on every prompt, so in a long session it may stop waiting. Run `/slow-design wait` again to remind it. Typing `slow design wait` as a prompt does nothing in Copilot.

### Pi

```bash
pi install npm:@mattobee/slow-design
```

Or install from GitHub with `pi install git:github.com/mattobee/slow-down-design`.

Make the agent wait for you for the rest of the session with `/slow-design wait`, and go back to the default with `/slow-design auto`. On wait, every prompt reminds the agent to use the think-before-designing skill when designing something new, show you what it wrote for each angle, and wait for you to agree or change something before it makes anything. If the agent is running without you, it takes its recommended options and carries on instead. On auto, the skills load on their own when the agent judges them useful, and only wait on choices that are hard to reverse.

### Antigravity CLI

Antigravity CLI replaces Gemini CLI.

```bash
agy plugin install https://github.com/mattobee/slow-down-design
```

`/slow-design wait` is not available in Antigravity yet.

### Cursor, VS Code, Kiro, and other Agent Plugins clients

This repository is an [Agent Plugins](https://agent-plugins.org) package, so any [compatible client](https://agent-plugins.org/compatible-clients) can install it from `https://github.com/mattobee/slow-down-design`. See your client's docs for the steps:

- [Cursor](https://cursor.com/docs/plugins)
- [VS Code](https://code.visualstudio.com/docs/agent-customization/agent-plugins)
- [Kiro](https://kiro.dev/docs/powers/)

### Other agents (OpenCode, Windsurf, and more)

The [skills CLI](https://skills.sh) copies the skills into the right folder for many agents:

```bash
npx skills add mattobee/slow-down-design
```

Pick the agent with `--agent`, and add `--global` to install for your user instead of the project.

This installs the skills only. `/slow-design wait` only comes with the plugin, so it is not included.
