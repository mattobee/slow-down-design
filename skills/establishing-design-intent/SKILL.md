---
name: establishing-design-intent
description: >
  Recovers why a piece of work is being done and restates the problem before anything is built.
  Use when a request asks for something new to be built and gives no reason or no named user, or
  states a problem that is really a solution. Skip for bug fixes, refactors, renames, changes to
  something that exists, and requests that already state the problem and who has it.
license: MIT
---

# Establishing design intent

Work arrives with a solution attached and the reason left behind. This recovers the reason and
checks that the stated problem is the real one. If the request already says what problem it
solves and who has it, carry on without comment.

## Recover the reason

Look for the answer before asking for it. A ticket, a linked issue, a commit history, a
changelog, a design file or earlier messages in the conversation usually hold it, and asking for
something already written is the fastest way to be switched off.

Three things have to be known:

- **Who has the problem.** A role or a situation, not "users".
- **What goes wrong for them now.** Observable behaviour, not a missing feature.
- **What changes if this ships.** What those people would do differently.

If any of the three cannot be recovered from what is available, ask for that one. Nothing else
in this skill is worth a question, because every other gap can be filled with a proposal.

## Restate the problem

Say the problem back without the solution inside it. "We need a settings page" is a mechanism.
"People cannot tell which notifications they signed up for" is a problem. The difference decides
whether anything else can be considered, so the restatement is the work, not a preamble to it.

Then write the problem a second way, from a different angle: a different person affected, a
different point in the sequence, or the same problem one level up. Two statements that both
survive are usually a sign the real problem is the one underneath them.

## Output

Two lines. The problem restated without a mechanism in it, and who has it. Then start building.
The other two answers inform the work without needing to be printed.

Stop for an answer only when none of the three could be recovered and the work is expensive to
redo. A wrong guess on a small change costs less than the wait.

If this request has already been paused once for a different reason, add one line here
rather than a section. Several pauses on one request is the thing that gets a plugin removed.

## Never trade away

A problem statement that names no person is not a problem statement. If the only available
answer to who has the problem is "the business", say that plainly rather than inventing a user,
because an invented user is what makes accessibility and edge cases disappear later.

## Gotchas

These are predicted, not yet observed in evals. Revise once there is eval evidence.

- Asking for the reason when a linked ticket states it. Read first.
- Accepting the request's own words as the problem. A feature name is not a problem.
- Producing a second restatement that is the first one reworded. If both would lead to the same
  build, there is only one statement.
- Holding up a reversible change for an answer. State the reading and go.
