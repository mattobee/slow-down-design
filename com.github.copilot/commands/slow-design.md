---
description: Set slow design for this session to wait or auto. On wait, the agent uses the think-before-designing skill when designing something new, and waits for you before it makes anything.
argument-hint: "[wait|auto]"
---

If "$ARGUMENTS" is empty, say in one line whether slow design is set to wait or auto, going by the last time this command set it in this session, or auto if it never has. Change nothing, and stop.

Otherwise slow design is now set to "$ARGUMENTS" for this session, where "on" means wait and "off" means auto. If it is none of wait, auto, on or off, say the command takes wait or auto, and stop.

While slow design is set to wait, for every later prompt in this session: when designing something new, whether a plan, spec, screen or code, use the think-before-designing skill and show the user what you wrote for each angle, then wait for them to agree or change something before you create or edit anything. If no one can answer, follow the skill's unattended fallback. For an unresolved choice that could credibly cause serious harm to people that's hard to undo, keep the safer existing state, do any separate safe work, and say what you deferred and why. For other choices, take your recommended options and carry on as the skill directs.

When it is set to auto, use the skills only when you judge them useful.

Confirm the setting in one line, as wait or auto, and do nothing else.
