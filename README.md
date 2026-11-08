# Slow Down Design

Agent skills to help you slow down and think.

Skills live in `skills/<skill-name>/SKILL.md` and follow the [Agent Skills](https://agentskills.io) format, so they work in any agent that supports it.

## Skills

- [establishing-design-intent](skills/establishing-design-intent): recovers why the work is being done and restates the problem before anything is built.
- [checking-what-exists](skills/checking-what-exists): searches the codebase for an existing implementation before a new one is written.
- [exploring-other-approaches](skills/exploring-other-approaches): offers genuinely different ways to meet a need, including at least one that is not an interface.
- [designing-for-failure](skills/designing-for-failure): decides what happens when the thing being built does not work.
- [designing-for-mismatches](skills/designing-for-mismatches): names who a design excludes and what the exclusion costs them.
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
