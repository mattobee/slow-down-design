---
name: designing-for-mismatches
description: Names who the work excludes and what the exclusion costs them, before it is built. Use when the work involves a screen, form, control, flow, chart, table, notification, error message or any content a person reads or operates. Skip for work with no human-facing surface, such as internal utilities, build configuration and data migrations.
license: MIT
---

# Designing for mismatches

A design fits some people and not others, and the people it does not fit are rarely present when it is designed. Name them while the design is cheap to change. If the work has no human-facing surface, carry on without comment.

## Find the mismatches

A mismatch is a gap between what the design assumes and what a person has. Go through these and name the ones this work creates. Two or three specific mismatches are more use than a complete list.

- **Sight.** Operated without seeing it, at four times the text size, or with colour carrying no meaning of its own.
- **Hearing.** Any sound, video or audio cue, and what replaces it.
- **Movement.** Operated by keyboard alone, by voice, by one hand, or with a tremor. Target sizes, drag interactions and anything on a timer.
- **Attention and memory.** Interrupted halfway and returned to an hour later. Anything that has to be remembered between steps or read at speed.
- **Reading and language.** Read by someone translating as they go, or reading a second language, or in a hurry. Jargon, idiom and sentence length.
- **Situation.** One bar of signal, a four-year-old device, bright sunlight, a loud room, a shared computer, no time.
- **Data about people.** Names, addresses, dates, genders, pronouns and titles that do not fit the field. What happens to the person whose real answer the form will not accept.

## Name the cost

For each mismatch, say what the person cannot do, not that the design is inaccessible. "Cannot complete checkout without a mouse" is actionable. "Poor accessibility" is not. The cost is what gets the fix prioritised.

Fix the ones you can fix in this work, and say in one line which you could not.

## Output

Two or three mismatches, one line each: who, what they cannot do, and what you did about it. Write these lines in your reply to the user. They are for the user to check, not for your own planning. Then build. No question unless a fix needs a product decision, such as dropping a timer.

If this request has already been paused once for a different reason, add one line here rather than a section. Several pauses on one request costs the user more than the checks are worth.

## Never trade away

None of this is a later phase. A keyboard path, a text alternative, a visible focus indicator, a label and an announced error all cost less now than after the interface exists.

## Gotchas

- Naming the standard instead of the person. A criterion number says nothing about who is stuck.
- Listing every category when two apply.
- Describing the problem and building the thing anyway. Fix what is fixable in this work.
- Fixing the mismatches without naming them. The user cannot weigh an exclusion they never saw.
- Treating a mismatch as a permanent condition. Most are situational.
- Assuming a component library makes this unnecessary. Accessible components still compose into inaccessible pages.
