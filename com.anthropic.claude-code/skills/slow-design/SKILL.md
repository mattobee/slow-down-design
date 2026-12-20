---
name: slow-design
description: Set slow design for this session to wait or auto. On wait, every prompt reminds the agent to use the think-before-designing skill when designing something new, and to wait for you before it makes anything. On auto, the default, the agent uses the skills when it judges them useful. With nothing after it, says the current setting.
argument-hint: "[wait|auto]"
disable-model-invocation: true
# Keeps `npx skills add` from installing it; it needs the plugin hook to work.
metadata:
  internal: "true"
---

The user ran the slow design command with "$ARGUMENTS". Reply in one line and do nothing else:

- wait or on: confirm slow design is now set to wait for this session. If the plugin's hook asks you to offer the status line label, ask that question after it.
- auto or off: confirm slow design is now set to auto for this session.
- Nothing: say whether slow design is currently set to wait or auto, as the plugin's hook reports with this prompt, and that the command takes wait or auto. If the hook reported nothing, say you cannot tell.
- Anything else: say the command takes wait or auto, and that the setting has not changed.
