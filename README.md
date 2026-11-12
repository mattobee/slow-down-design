# Slow Down Design

Agent skills to help you slow down and think.

Skills live in `skills/<skill-name>/SKILL.md` and follow the [Agent Skills](https://agentskills.io) format, so they work in any agent that supports it.

## Skills

- [thinking-before-building](skills/thinking-before-building): runs five checks before something new is built: why it is needed, whether it already exists, whether another approach is better, how it fails, and who it leaves out.
- [surfacing-silent-decisions](skills/surfacing-silent-decisions): lists the choices nobody asked for, ranked by what they will cost to change later.

## Install

### Claude Code

```text
/plugin marketplace add mattobee/slow-down-design
/plugin install slow-down-design@slow-down-design
```

### Codex

```bash
codex plugin marketplace add mattobee/slow-down-design
codex plugin add slow-down-design@slow-down-design
```

### GitHub Copilot CLI

```bash
copilot plugin marketplace add mattobee/slow-down-design
copilot plugin install slow-down-design@slow-down-design
```

### Gemini CLI

```bash
gemini extensions install https://github.com/mattobee/slow-down-design
```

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
