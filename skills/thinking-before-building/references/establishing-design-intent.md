# Establishing design intent

Work arrives with a solution attached and no reason given. Find the reason and check that the stated problem is the real one. If the request already says what problem it solves and who has it, carry on without comment.

## Find the reason

Look for the answer before asking for it. A ticket, a linked issue, a commit history, a changelog, a design file or earlier messages in the conversation usually hold it. Ask only for what none of those contain.

Three questions have to be answered:

- **Who has the problem.** A role or a situation, not "users".
- **What goes wrong for them now.** Observable behaviour, not a missing feature.
- **What changes if this ships.** What those people would do differently.

If one of the answers is not in what you have, ask for that one. Every other gap can be filled with a proposal instead.

## Restate the problem

Say the problem back without the solution inside it. "We need a settings page" is a mechanism. "People cannot tell which notifications they signed up for" is a problem. No other option can be considered while the problem still has a mechanism in it.

Then write the problem a second way, from a different angle: a different person affected, a different point in the sequence, or the same problem one level up. If both survive, the real problem is often the one underneath them.


## Never trade away

A problem statement needs a person in it. If the only available answer is "the business", say that plainly rather than inventing a user, because invented users have no real needs to design for.

## Gotchas

- Asking for the reason when a linked ticket states it. Read first.
- Accepting the request's own words as the problem. A feature name is not a problem.
- Producing a second restatement that is the first one reworded. If both lead to the same build, there is one statement.
- Holding up a reversible change for an answer. State the reading and go.
