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

- [think-before-designing](skills/think-before-designing): thinks about the design from several angles before making something new.
- [report-silent-decisions](skills/report-silent-decisions): lists the decisions the agent made without asking you, ranked by what they'll cost to change later, including before a commit or pull request.
- [critique-design](skills/critique-design): on request, crits a design, flow or spec against who it's for and what they're trying to do. Changes nothing.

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

By default, the skills load when the agent thinks they apply and only pause on choices that are hard to reverse.

Run `/slow-design wait` to make the agent wait every time. Before designing something new, it runs the think-before-designing skill, shows you what it wrote for each angle, and waits for you to agree or change something before it makes anything. If it's running unattended, it takes its recommended options and carries on. Run `/slow-design auto` to return to the default, or `/slow-design` on its own to check the current setting.

Support varies by client:

- OpenCode, Pi and Claude Code remind the agent on every prompt. Once `think-before-designing` is loaded or attached in a turn, they also block the client's built-in file editing tools until you answer its question picker or your next reply is delivered (shell commands aren't blocked; Pi skips this check outside interactive TUI mode, Claude Code skips it in `dontAsk` mode or if neither `jq` nor `python3` is installed, and OpenCode keeps wait mode on any session where you turned it on). OpenCode shows wait mode in its footer and Pi in its status bar automatically. Claude Code offers to add `[SLOW DESIGN]` to its status line the first time you turn wait mode on, and also accepts `slow design wait` or `slow design auto` as a prompt.
- GitHub Copilot CLI doesn't remind the agent on every prompt, so in a long session it may stop waiting. Run `/slow-design wait` again to remind it.
- Codex and Antigravity CLI don't support wait mode yet (Codex doesn't load the plugin hook). Installs through the skills CLI only copy the skills, not the plugin.
