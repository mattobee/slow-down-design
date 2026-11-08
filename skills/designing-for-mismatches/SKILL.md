---
name: designing-for-mismatches
description: >
  Names who a design excludes and what the exclusion costs them, before it is built. Use when
  the work involves a screen, form, control, flow, chart, table, notification, error message or
  any content a person reads or operates. Skip for work with no human-facing surface, such as
  internal utilities, build configuration and data migrations.
license: MIT
---

# Designing for mismatches

A design fits some people and not others, and the ones it does not fit are usually absent from
the room it was designed in. This names them while the design is still cheap to change. If the
work has no human-facing surface, carry on without comment.

## Find the mismatches

A mismatch is a gap between what the design assumes and what a person has. Go through these and
name the ones this work actually creates. Two or three real mismatches beat a complete list.

- **Sight.** Operated without seeing it, at four times the text size, or with colour carrying
  no meaning of its own.
- **Hearing.** Any sound, video or audio cue, and what replaces it.
- **Movement.** Operated by keyboard alone, by voice, by one hand, or with a tremor. Target
  sizes, drag interactions and anything on a timer.
- **Attention and memory.** Interrupted halfway and returned to an hour later. Anything that
  has to be remembered between steps or read at speed.
- **Reading and language.** Read by someone translating as they go, or reading a second
  language, or in a hurry. Jargon, idiom and sentence length.
- **Situation.** One bar of signal, a four-year-old device, bright sunlight, a loud room, a
  shared computer, no time.
- **Data about people.** Names, addresses, dates, genders, pronouns and titles that do not fit
  the field. What happens to the person whose real answer the form will not accept.

## Name the cost

For each mismatch, say what the person cannot do, not that the design is inaccessible. "Cannot
complete checkout without a mouse" is actionable. "Poor accessibility" is not. The cost is what
makes the fix get prioritised.

Then fix the ones you can fix now, in the thing you are building, and say in one line which you
could not.

## Output

Two or three mismatches, one line each: who, what they cannot do, and what you did about it.
Then build. No question unless a fix needs a product decision, such as dropping a timer.

If this request has already been paused once for a different reason, add one line here
rather than a section. Several pauses on one request is the thing that gets a plugin removed.

## Never trade away

Nothing here is a later phase. A keyboard path, a text alternative, a visible focus indicator,
a label and an announced error cost less now than after the interface exists, and a mismatch
found after release is found by the person it excluded.

## Gotchas

These are predicted, not yet observed in evals. Revise once there is eval evidence.

- Naming the standard instead of the person. A criterion number says nothing about who is
  stuck.
- Listing every category. Two real mismatches beat seven generic ones.
- Describing the problem and building the thing anyway. Fix what is fixable in this change.
- Treating a mismatch as a permanent condition. Most are situational and most people meet them
  eventually.
- Assuming a component library makes this unnecessary. The composition is where it breaks.
