---
name: slow-design
description: Set slow design for this session to wait or auto. On wait, every prompt reminds the agent to use the think-before-designing skill when designing something new, and to wait for you after going through its angles. On auto, the default, the agent uses the skills when it judges them useful.
argument-hint: "[wait|auto]"
disable-model-invocation: true
# Keeps `npx skills add` from installing it; it needs the plugin hook to work.
metadata:
  internal: "true"
---

Slow design is now set to "$ARGUMENTS" for this session, where "on" means wait and "off" means auto. If it is none of wait, auto, on or off, say the command takes wait or auto. Otherwise confirm the setting in one line, as wait or auto, and do nothing else.
