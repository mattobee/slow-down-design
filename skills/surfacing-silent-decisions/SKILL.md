---
name: surfacing-silent-decisions
description: >
  Lists the choices made during a piece of work that nobody asked for, ranked by what they will
  cost to change later. Use when you have just generated or changed code of any size, or the user
  says "what did you decide", "what did you assume" or asks what to review. Skip when the change
  is a single edit the user specified exactly, such as a rename or a copy change.
license: MIT
---

# Surfacing silent decisions

Building anything means making dozens of choices nobody asked about. Most do not matter. A few
are expensive to reverse and will not be noticed for months. This lists them. If every choice
in the work was specified by the user, carry on without comment.

## Find the decisions

Look back over what you just produced and find the points where you picked one thing over
another without being told to. The question is not "what did I write" but "where could a
reasonable person have written something else".

The places they hide:

- **Names.** Of anything other people will type or import: a route, a field, a prop, an event,
  a table, a file.
- **Shapes.** A list where a map would do, nullable where required would do, a string where an
  enum would do, nesting depth, where state is held.
- **Defaults.** Any value a caller can leave out. The default is the behaviour almost everyone
  gets.
- **Boundaries.** What validates where, what the module exports, what is public.
- **Omissions.** What you decided not to handle. A case left out is a decision, and it is the
  one nobody can see in the diff.
- **Dependencies.** Anything added, and the version constraint chosen for it.

## Rank by cost to change

Order the list by what reversing the choice would cost once other code and other people depend
on it. Something only this file sees is cheap for ever. Anything stored, exported, sent over a
network or typed by a user gets expensive fast, and that is where the review time belongs.

Low-cost choices do not go on the list at all. A list of everything is the same as no list.

## Output

At most five lines, highest cost first. Each line: the choice, the alternative, and what
reversing it would touch later. Then stop. This reports and changes nothing.

Say nothing about the choices the user specified. They already know those.

If this request has already been paused once for a different reason, add one line here
rather than a section. Several pauses on one request is the thing that gets a plugin removed.

## Never trade away

A silent decision that removed a keyboard path, an error announcement, a label, a validation or
an escape from a flow goes on the list regardless of its cost to reverse, because those are the
omissions least likely to be noticed by the people reviewing and most likely to be noticed by
the people they lock out.

## Gotchas

These are predicted, not yet observed in evals. Revise once there is eval evidence.

- Listing what the code does instead of what was chosen. A summary is not this.
- Including choices the user specified. Those are not silent.
- Ordering by how interesting the choice was rather than by cost to reverse.
- Omitting the omissions. What was left unhandled is the hardest item to see and the most
  valuable one on the list.
- Running to twenty lines. Five, or the list gets skimmed and nothing is reviewed.
