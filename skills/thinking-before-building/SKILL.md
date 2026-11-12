---
name: thinking-before-building
description: "Five checks before building something new: why it is needed, whether it exists, whether another approach is better, how it fails, and who it leaves out. Use before writing code, a design, a spec or a PRD for a new feature, page, screen, form, flow, component, helper, endpoint, report, integration, upload, payment, sign-in or background job. Applies even when the request looks simple enough to just build. Skip for bug fixes, refactors, renames, copy or styling changes, and edits the user has specified exactly."
license: MIT
---

# Thinking before building

Run every check that applies. Most take one line. Say nothing about checks that do not apply.

Write the results in your reply before you create or edit anything. They are for the user to check, not for your own planning. Searching and reading first is fine.

## 1. Why

- **Applies:** the request names something new but not who has the problem or what goes wrong for them.
- **Do:** look for the reason in the ticket, issue, history or conversation first. Restate the problem without the solution in it.
- **Write:** the problem, and who has it (a role or situation, not "users"). Two lines.
- **Detail:** [references/establishing-design-intent.md](references/establishing-design-intent.md)

## 2. What exists

- **Applies:** anything new is about to be made.
- **Do:** search by likely names and synonyms, then by shape, then nearby. Check the design system and installed packages. If it exists and you can change it, use it and carry on with the request.
- **Write:** one line on what you found and how you used it. Nothing if nothing exists.
- **Detail:** [references/checking-what-exists.md](references/checking-what-exists.md)

## 3. Other approaches

- **Applies:** the request names a mechanism (a page, report, integration, automation) rather than an outcome.
- **Do:** state the need without the mechanism. Pick up to three options, at least one of: change nothing, change a default, change a process, change something that exists, or build something that is not an interface.
- **Write:** one line per option (what, cost, what it gives up), then one line on which you will build and why.
- **Detail:** [references/exploring-other-approaches.md](references/exploring-other-approaches.md)

## 4. Failure

- **Applies:** a form, upload, payment, sign-in, network call, background job, multi-step flow, or anything a person can abandon.
- **Do:** decide the behaviour for each state that can happen: empty, loading, slow, partial, cut off, denied, failed, left and came back, backed out. Recover automatically where you can.
- **Write:** one line per state, with its behaviour.
- **Detail:** [references/designing-for-failure.md](references/designing-for-failure.md)

## 5. Who it leaves out

- **Applies:** anything a person sees or operates.
- **Do:** find two or three mismatches across sight, hearing, movement, attention and memory, reading and language, situation, and data about people. Fix them in this work.
- **Write:** one line each: who, what they cannot do, what you did about it.
- **Detail:** [references/designing-for-mismatches.md](references/designing-for-mismatches.md)

## Then

- Build.
- Ask at most one question across all checks, and only when the answer cannot be found and the work is expensive to redo.
- Wait for the user's choice only when it is expensive to reverse: a data model, stored data, a public interface or navigation.

## Never trade away

Accessibility, security, validation at trust boundaries, and error handling that prevents data loss. No check makes an option cheaper by dropping one.

## Gotchas

- Running one check and skipping the rest.
- Doing the checks in your head and showing only the result.
- Asking one question per check.
- Reporting a check that found nothing.
