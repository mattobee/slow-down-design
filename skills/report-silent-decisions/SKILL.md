---
name: report-silent-decisions
description: Lists the choices made during the work that nobody asked for, ranked by what they will cost to change later. Use when you have just produced or changed anything of any size, and when the user asks what you decided or assumed, for a summary of what you did, what to check or review, what is risky, or whether you made calls they should know about. Skip when the work is a single edit the user specified exactly, such as a rename or a copy change.
license: MIT
---

# Surfacing silent decisions

Building anything means making dozens of choices nobody asked about. Most do not matter. A few are expensive to reverse and will not be noticed for months. List those. If every choice in the work was specified by the user, carry on without comment.

## Find the decisions

Look back over what you just produced and find the points where you picked one thing over another without being told to. The question is not "what did I write" but "where could a reasonable person have written something else".

The places they hide:

- **Names.** Of anything other people will type, import or read: a route, a field, an event, a table, a label, a heading.
- **Shapes.** A list where a map would do, optional where required would do, nesting depth, where state is held, how many steps a flow has.
- **Defaults.** Any value a caller or a person can leave alone. The default is what almost everyone gets.
- **Boundaries.** What validates where, what is exposed to other people, what is public.
- **Omissions.** What you decided not to handle. A case left out is a decision, and nothing in the output shows it was left out.
- **Dependencies.** Anything added, and the version constraint chosen for it.

## Rank by cost to change

Order the list by what reversing the choice would cost once other code and other people depend on it. Something only this file sees stays cheap. Anything stored, exported, sent over a network or typed by a user gets expensive quickly, so that is where review time should go.

Low-cost choices do not go on the list at all.

## Output

At most five lines, highest cost first. Each line: the choice, the alternative, and what reversing it would touch later. This reports and changes nothing.

Say nothing about choices the user specified.

If this request has already been paused once for a different reason, add one line here rather than a section. Several pauses on one request costs the user more than the checks are worth.

## Never trade away

A silent decision that removed a keyboard path, an error announcement, a label, a validation or an escape from a flow goes on the list regardless of its cost to reverse, because nothing in the output shows it is missing.

## Gotchas

- Listing what the code does instead of what was chosen.
- Including choices the user specified. Those are not silent.
- Ordering by how interesting the choice was rather than by cost to reverse.
- Omitting the omissions. What was left unhandled is the hardest item to see.
- Running to twenty lines. A long list gets skimmed.
