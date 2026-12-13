---
name: thinking-before-building
description: "Five checks before building something new: why it is needed, whether it exists, whether another approach is better, how it fails, and who it leaves out. Use before writing code, a design, a spec or a PRD for a new feature, page, screen, form, flow, component, chart, helper, type, endpoint, report, integration, upload, payment, sign-in or background job, for a new error message, email or announcement, and when the user asks for options. Applies even when the request looks simple enough to just build. Skip for bug fixes, refactors, renames, edits to existing copy or styling, tests, docs, migrations, infrastructure, build or config changes, and edits the user has specified exactly."
license: MIT
---

# Thinking before building

Go through all five checks in order. For each, decide whether it applies. Leave out checks that do not apply, without comment. If unsure, leave it out.

Read and search first if you need to. Then stop and send one message with the blocks for the checks that apply, in check order. Only after that message, create or edit files. If what you are making is text in your reply, such as a plan, message or announcement, put the blocks above it.

## Format

If Why applies:

```text
Problem: <the problem without the solution in it>
Who has it: <a role or situation, not "users">
```

If something exists:

```text
Existing: <what you found and how you used it>
```

If Other approaches applies:

```text
Options:
1. <option>: <cost>, gives up <what>
2. ...
Building: <which and why>
```

If Failure applies:

```text
Failure states:
- <state>: <behaviour>
```

If Who it leaves out applies:

```text
Who it leaves out:
- <who>: cannot <what>. <what you did about it>
```

Then build.

## 1. Why

- **Applies:** the request names something new but not who has the problem or what goes wrong for them.
- **Skip:** the request, its ticket or the conversation already says who has the problem.
- Look for the reason in the ticket, issue, history or conversation before asking.
- If the only answer is "the business", say so. Do not invent a user.

## 2. What exists

- **Applies:** anything new is about to be made.
- Search by likely names and synonyms, then by shape, then nearby. Check the design system and installed packages.
- If it exists and you can change it, use it or extend it in place, then carry on with the request.
- If it exists somewhere you cannot change, say so and stop.
- A near match with different validation, error handling, accessibility or security is not the same thing. Do not reuse it.
- For things you cannot see (another team's service, a vendor, a manual process), ask in one line, only if the answer would change what gets made.
- Write nothing if nothing exists.

## 3. Other approaches

- **Applies:** the request names a mechanism (a page, button, banner, report, integration, automation) rather than an outcome, or the user asks for options.
- **Skip:** the user has already compared options or chosen one.
- Up to three options. At least one of: change nothing, change a default, change a process, change something that exists, or build something that is not an interface.
- Three versions of one screen are one option.
- "Change nothing" needs its cost.

## 4. Failure

- **Applies:** a form, upload, payment, sign-in, network call, background job, multi-step flow, or anything a person can abandon.
- States: empty, loading, slow, partial, cut off, denied, failed, left and came back, backed out. List only the ones that can happen.
- Recover automatically where you can. A retry with backoff beats a retry button.
- Not signed in, not permitted and session expired each need their own message.
- Errors are announced to assistive technology, and the person's input survives.

## 5. Who it leaves out

- **Applies:** anything a person sees, reads or operates.
- Two or three mismatches, across sight, hearing, movement, attention and memory, reading and language, situation, and data about people (names, genders, addresses that do not fit the field).
- Say what the person cannot do, not that it is inaccessible. Name the person, not the standard.
- Fix what you can in this work. Say in one line what you could not.

## Rules

- Do not go from reading straight to editing. The checks message comes between them.
- Ask at most one question across all checks, and only when the answer cannot be found and the work is expensive to redo.
- Wait for the user's choice only when it is expensive to reverse: a data model, stored data, a public interface or navigation.
- No option is cheaper for dropping accessibility, security, validation at trust boundaries, or error handling that prevents data loss.
