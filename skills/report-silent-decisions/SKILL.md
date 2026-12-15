---
name: report-silent-decisions
description: Lists the design and product choices nobody asked for in work you made, ranked by what they will cost to change later: what people see, read and can do, who can do it, what happens when it goes wrong, who is left out, and which components or patterns were used. Use after you write or change a plan, spec, flow, screen, copy or user-facing code, when the user asks what you decided or assumed, what to check before it ships or goes to the team, what is risky, or whether calls were made they should know about. Skip internal engineering choices such as storage, schemas, API shape, concurrency or libraries, and a single edit the user specified exactly, such as a rename or a copy change.
license: MIT
---

# Surfacing silent decisions

Building anything means making dozens of choices nobody asked about. Most do not matter. A few are expensive to reverse and will not be noticed for months. List the design and product ones: what people see, read and can do, and who can do it. Leave out internal engineering choices such as storage, schemas, API shape, concurrency, libraries and how code is split, unless they change what people see or can do. If every choice in the work was specified by the user, carry on without comment.

## Find the decisions

Look back over what you just produced and find the points where you picked one thing over another without being told to. The question is not "what did I make" but "where could a reasonable person have made something else".

Where to look:

- **Names and words:** Anything people will read, learn or type: the term for a concept, a label, a heading, the tone of a message, a field on a form, the address of a page.
- **Structure:** How many steps a flow has, what goes on which page, what is grouped together, what is hidden behind a click, which fields are required.
- **Priority:** What comes first, what stands out, which action is the main one, the order of options.
- **Picks from a library:** Which component, pattern or token you chose after checking documentation, a design system, Storybook or an MCP server, when it offered others that could have done the job. Say what the pick rested on, such as the guidance you followed, so the user knows why. Building your own when it had one is a pick too.
- **Defaults:** Anything a person can leave alone: a preselected option, opt-in or opt-out, a sort order, a setting. The default is what almost everyone gets.
- **Boundaries:** Who can see or do what, and what is public.
- **Omissions:** What you decided not to handle. A case left out is a decision, and nothing in the output shows it was left out.
- **New parts:** A component or pattern made for this work that a design system already has, or that others will now reuse.

## Rank by cost to change

Order the list by what reversing the choice would cost once people and other work depend on it. A choice is expensive to change if people will learn it, if it is published or sent to people, if it decides what people's data is used for, or if others will design on it. Any other choice is cheap, because reversing it would change nothing outside this piece of work, such as the order of two equal options in a draft. Leave cheap choices off the list. Judge the cost by what depends on the choice, not by how small the edit to reverse it would be. For a plan, spec or design, judge the cost by what changing the product it describes would take, not by the edit to the document.

## Output

One line per choice, highest cost first. Each line: the choice, the alternative, and what reversing it would touch later. Omissions go in the list like any other choice: do not add a separate note about what you left out. Put related items in one line instead of one line each, such as several things left out of the same flow. This reports and changes nothing.

Say nothing about choices the user specified.

If this request has already been paused once for a different reason, add one line here rather than a section. Pausing the same request twice wastes the user's time.

## Always list

A silent decision that removed a keyboard path, an error announcement, a label, a validation or a way out of a flow goes on the list regardless of its cost to reverse, because nothing in the output shows it is missing.

## Gotchas

- Listing what the work does instead of what was chosen.
- Including choices the user specified. Those are not silent.
- Ordering by how interesting the choice was rather than by cost to reverse.
- Leaving out the omissions. What was left unhandled is the hardest item to see.
- Listing cheap choices to look thorough. People skim long lists, and the expensive choices get lost.
