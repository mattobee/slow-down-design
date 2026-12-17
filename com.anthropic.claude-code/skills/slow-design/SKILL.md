---
name: slow-design
description: Turn slow design mode on or off for this session. While on, every prompt reminds the agent to use the think-before-designing skill when designing something new, and to wait for you after its checks.
argument-hint: "[on|off]"
disable-model-invocation: true
# Keeps `npx skills add` from installing it; it needs the plugin hook to work.
metadata:
  internal: "true"
---

Slow design mode is now "$ARGUMENTS" for this session. If that is not "on" or "off", say the command takes on or off. Otherwise confirm it in one line and do nothing else.
