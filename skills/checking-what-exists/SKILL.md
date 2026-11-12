---
name: checking-what-exists
description: Searches for something that already does this before a new one is made. Use when a request asks to add or create a component, pattern, screen, flow, helper, endpoint or type, or when the user says "we need a component for" or "write a function that". Skip when the user has named the thing to change, or the work is editing something that exists.
license: MIT
---

# Checking what exists

You cannot see everything that already exists, either in the material you can read or in the organisation around it. Both are places a second version gets made by accident. Look before making. If nothing comparable turns up, carry on and say nothing.

## What you can read

A second version is cheap to make and expensive to own: the two drift apart, and a fix lands in one of them. This is worse for a pattern than for a function, because the drift shows up in front of people.

Search whatever you have, in this order, stopping at the first pass that finds something:

1. **Name.** Search for the names it might have, including ones another author would have picked. A date formatter may be `formatDate`, `toDisplayDate` or `prettyDate`. A confirmation pattern may be a dialog, a modal, a sheet or an alert.
2. **Shape.** Search for how it is used rather than what it is called: the arguments it takes, the route, the table, the steps in a flow, where it sits in a journey.
3. **Neighbourhood.** List where it would belong and read what is there already. Related things sit together, whether that is a directory, a page of a design system, or a section of a spec.

Check the design system and the dependency manifest, where either exists. A pattern, token or component may already be documented, and an installed package may already do this.

## What you have to ask

You can search what you have, not what the organisation has. Ask in one line instead of guessing, and only when the answer would change what gets made.

- **Somewhere you cannot see.** A sibling repo, a shared package, a design system you have no access to, or a service another team runs.
- **Something already paid for.** A vendor, an internal tool, or a feature of a platform in use.
- **Someone already doing it.** A manual process, a standing report, or a phone line.

## When something exists

If it exists somewhere you cannot change, say so and stop. The answer there is not a second one.

If you can change it, use it the way its neighbours use it, and carry on with the rest of the request. If it almost fits, extend it in place rather than copying it, and say in one line what you changed and why the original shape was not enough.

If extending it would distort it, write the new one and name both it and the difference, so the next person does not repeat this search.

## Output

One line when something exists: what you found, where, and whether you used or extended it. Say nothing when nothing does.

If this request has already been paused once for a different reason, add one line here rather than a section. Several pauses on one request costs the user more than the checks are worth.

## Never trade away

Code that is close in shape but different in validation, error handling, accessibility or security is not interchangeable. Bending one to serve both drops those protections from the path that needed them.

## Gotchas

- Searching only the name you would have used. Try the synonyms.
- Adding a pattern the design system already covers, because you could not find the code for it.
- Reporting the search when it found nothing.
- Stopping after the report. Finding the helper is not the whole request: use it and build what was asked.
- Asserting that a vendor or internal tool exists. Beyond what you can read you are asking, not finding.
- Reusing something whose error handling or validation differs from what this path needs.
- Treating a utility in a different package boundary as reusable when importing across that boundary is not something the project does.
