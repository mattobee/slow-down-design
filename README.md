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

The skills use `PRODUCT.md` for goals, users and constraints, and `DESIGN.md` for patterns and standards. Put either or both at your project's root. If you don't have these files, there's nothing to set up. `report-silent-decisions` flags choices that contradict them so you can decide what to change.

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

Run `/slow-design wait` to make the agent wait for you every time it designs something new. It uses [think-before-designing](skills/think-before-designing), shows you what it wrote for each angle, and waits for you to agree or change something before it makes anything. If no one can answer, the skill tells it to carry on where it can without making unresolved choices that could cause serious harm that's hard to undo.

- `/slow-design auto` returns to the default: the agent loads skills when it thinks they apply and only pauses on choices that are hard to reverse or could cause serious harm that's hard to undo.
- `/slow-design` on its own checks the current setting.

In wait mode, Claude Code, OpenCode and Pi remind the agent on every prompt. Once `think-before-designing` is loaded or attached in a turn, they block built-in file editing until you answer the client's question picker or your next reply reaches the agent. Shell commands aren't blocked.

By client:

- Claude Code skips the editing check in `dontAsk` mode or if neither `jq` nor `python3` is installed. It also accepts `slow design wait` and `slow design auto` as prompts and offers to add `[SLOW DESIGN]` to its status line the first time you turn wait mode on.
- OpenCode shows wait mode in the footer. Sessions where you turned it on keep wait mode and its editing check, even in unattended runs.
- Pi skips the editing check outside the interactive terminal UI and shows wait mode in its status bar.
- GitHub Copilot CLI's `/slow-design wait` doesn't remind the agent on every prompt, so in a long session it may stop waiting. Run `/slow-design wait` again to remind it.

### Experimental portable reminders

The repository's Agent Plugins 1.1 hook is off by default. In a client that supports portable prompt hooks, send exactly `slow design reminder on` as a plain-text prompt. The client should confirm without sending that control prompt to the model. Later prompts carry a short reminder to share consequential design choices, without pausing work. Send `slow design reminder reset` to stop new reminders. It doesn't remove earlier context. These aren't slash commands.

The setting lasts for the current root session, including resumes. A new session starts off. The hook needs Node.js on `PATH` and private state under the client's plugin data directory. Don't use portable reminders alongside `/slow-design wait` in the same session. The two modes don't share state and may both remind the agent. Reset portable reminders before switching to native wait, or switch native wait back to auto before opting in. The npm package doesn't load the portable hook.

For a local trial, run `node --test scripts/portable-reminder.test.mjs` or start Copilot CLI with `--plugin-dir /absolute/path/to/this/checkout` in an isolated test profile. Exit and restart without that flag to stop loading the checkout. The root package hasn't been exercised in an authenticated Copilot session. Windows isn't supported by the current state permission check. Marketplace installs, native discovery and overlap, missing Node.js behaviour and screen reader announcements aren't verified. Look for the hook's confirmation: `Slow Design reminders are on for this session.` or `New Slow Design reminders are off for this session.` A model reply isn't confirmation. [Hermes rejects the 1.1 manifest](https://github.com/mattobee/slow-down-design/issues/138).
- Codex and Antigravity CLI don't support wait mode yet (Codex doesn't load the plugin hook). Installs through the skills CLI only copy the skills, not the plugin.
