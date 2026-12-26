# Slow Design reminder prototype

A local [Agent Plugins 1.1](https://agent-plugins.org/specification) plugin that reminds the agent to share consequential design choices while they're still easy to change. It doesn't interrupt routine work or treat a prompt as approval.

## Try it

Use Node.js on your PATH and a client that supports portable `UserPromptSubmit` hooks. With Copilot CLI, use a disposable workspace and an isolated `HOME`, `COPILOT_HOME` and `COPILOT_CACHE_HOME`. Sign in only to that test profile if authorised. Start `copilot --plugin-dir /absolute/path/to/prototypes/portable-reminder`.

1. Send an ordinary prompt. Reminders start off.
2. Send exactly `slow design reminder on` as a plain-text prompt. The client should show a confirmation instead of sending that prompt to the model.
3. Send another ordinary prompt. The hook adds a reminder to the model context, not a message the client must display.
4. Send exactly `slow design reminder reset` to stop new reminders. This doesn't remove context already sent to the model.

These aren't slash commands. The same root session keeps its setting when resumed; a new root session starts off. The hook stores only empty private marker files keyed by a hash of the session ID under the client's `PLUGIN_DATA/reminder-sessions`. It doesn't store prompt text. Ordinary prompts aren't blocked if state is unavailable. If changing the setting fails, the control prompt reports that instead of confirming a change.

To undo, exit and restart without `--plugin-dir`. If you installed a copy, run `copilot plugin uninstall slow-design-reminder` in the isolated profile. Discard that profile to remove its plugin state and session history.

## What this proves

`node --test remind.test.mjs` checks the hook in isolation. Earlier synthetic tests with Copilot CLI 1.0.129 and `--plugin-dir` exercised portable hooks, confirmations, reset, resume, fresh sessions and prompts with stdin closed. They didn't exercise this package. The same released CLI installed and listed this package from a local path in a clean profile. Starting a session with the installed copy stopped at `Error: No authentication information found.` No normal credentials were used.

The CLI marks direct installs from local paths, repositories and URLs as deprecated. A local install isn't evidence that a released marketplace package installs or runs. The keyboard flow uses plain text without relying on colour or symbols. This package's confirmation output and screen reader announcement haven't been tested in the client.
