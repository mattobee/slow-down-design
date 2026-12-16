<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/logo-dark.png">
  <img src=".github/logo-light.png" alt="" width="251">
</picture>

# Slow Down Design

Agent skills to help you slow down and think.

Skills live in `skills/<skill-name>/SKILL.md` and follow the [Agent Skills](https://agentskills.io) format, so they work in any agent that supports it.

## Skills

- [think-before-designing](skills/think-before-designing): before something new is designed, in a plan, spec or code, picks which of seven checks apply: who has the problem, what already exists, other ways to solve it, how it fails, who can't use it, how it could be misused, and how you'll know it works.
- [report-silent-decisions](skills/report-silent-decisions): lists the choices nobody asked for, ranked by what they will cost to change later.
- [critique-design](skills/critique-design): when you ask for a crit of a design, screen, flow or spec, judges it against who it is for and what it should help them do: what works, what gets in their way, and what only testing could tell you. It changes nothing.

## Install

### Claude Code

```text
/plugin marketplace add mattobee/slow-down-design
/plugin install slow-design@slow-down-design
```

In Claude Code you can also turn on slow design mode for a session with `/slow-design on`. While it is on, every prompt reminds the agent to use the think-before-designing skill when designing something new, show you the results of its checks, and wait for you to agree or change something before it builds. If the agent is running without you, it takes its recommended options and carries on instead. Turn it off with `off`. Typing `slow design on` or `off` as a prompt works too. With the mode off, the skills still load on their own when the agent judges them useful, and only wait on choices that are hard to reverse.

Unless you use auto mode, Claude Code asks before the skill reads its own files, because the plugin is installed outside your project. Choose to allow reading from that folder for the session, or add this to the `permissions.allow` list in your settings so it doesn't ask again:

```json
"Read(~/.claude/plugins/cache/slow-down-design/**)"
```

### Codex

```bash
codex plugin marketplace add mattobee/slow-down-design
codex plugin add slow-design@slow-down-design
```

Slow design mode is not available in Codex yet. Codex does not load the plugin's hook, so typing `slow design on` does nothing. The skills work as normal.

### GitHub Copilot CLI

```bash
copilot plugin marketplace add mattobee/slow-down-design
copilot plugin install slow-design@slow-down-design
```

Turn on slow design mode for a session with `/slow-design on`, and off with `/slow-design off`. While it is on, the agent uses the think-before-designing skill when designing something new, shows you the results of its checks, and waits for you to agree or change something before it builds. If the agent is running without you, it takes its recommended options and carries on instead. Unlike in Claude Code, the agent is not reminded on every prompt, so in a long session it may stop following the mode. Run `/slow-design on` again to remind it. Typing `slow design on` as a prompt does nothing in Copilot.

### Pi

```bash
pi install npm:@mattobee/slow-design
```

Or install from GitHub with `pi install git:github.com/mattobee/slow-down-design`.

Turn on slow design mode for a session with `/slow-design on`, and off with `/slow-design off`. While it is on, every prompt reminds the agent to use the think-before-designing skill when designing something new, show you the results of its checks, and wait for you to agree or change something before it builds. If the agent is running without you, it takes its recommended options and carries on instead. With the mode off, the skills still load on their own when the agent judges them useful, and only wait on choices that are hard to reverse.

### Antigravity CLI

Antigravity CLI replaces Gemini CLI.

```bash
agy plugin install https://github.com/mattobee/slow-down-design
```

Slow design mode is not available in Antigravity yet.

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
