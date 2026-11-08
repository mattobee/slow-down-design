---
name: checking-what-exists
description: Searches for something that already does this, in this codebase or outside it, before a new one is written. Use when a request asks to add or create a component, helper, utility, hook, endpoint or type, or when the user says "write a function that" or "we need a component for". Skip when the user has named the file to change, or the work is editing something that already exists.
license: MIT
---

# Checking what exists

You cannot see the whole codebase, or what the organisation already has. Both are places a second version gets written by accident. Look before writing. If nothing comparable turns up, carry on and say nothing.

## In this codebase

A second implementation is cheap to write and expensive to own: the two drift apart, and a bug gets fixed in one of them.

Three passes, in this order, stopping at the first that finds something:

1. **Name.** Grep for the names it might have, including ones a different author would have picked. A date formatter may be `formatDate`, `toDisplayDate`, `humanizeDate` or `prettyDate`.
2. **Shape.** Grep for the signature or the call site rather than the name: the argument types, the returned shape, the route pattern, the table name.
3. **Neighbourhood.** List the directory where this would belong and read its index or barrel file. Related code tends to sit together, so it is often in the directory you were about to write in.

Check the dependency manifest too. An installed package may already do this, and adding a second library for it duplicates at the dependency level.

## Outside this codebase

You can grep a repository, not an organisation. Ask in one line instead of guessing, and only when the answer would change what gets built.

- **Another repository.** A sibling repo, a shared package, or a service another team runs.
- **Something already paid for.** A vendor, an internal tool, or a feature of a platform in use.
- **Someone already doing it.** A manual process, a standing report, or a phone line.

## When something exists

If it exists outside the codebase, say so and stop. The answer there is not a second one.

In the codebase, use it the way the surrounding code uses it. If it almost fits, extend it in place rather than copying it, and say in one line what you changed and why the original shape was not enough.

If extending it would distort it, write the new one and name both it and the difference, so the next person does not repeat this search.

## Output

One line when something exists: what you found, where, and whether you used or extended it. Say nothing when nothing does.

If this request has already been paused once for a different reason, add one line here rather than a section. Several pauses on one request costs the user more than the checks are worth.

## Never trade away

Code that is close in shape but different in validation, error handling, accessibility or security is not interchangeable. Bending one to serve both drops those protections from the path that needed them.

## Gotchas

- Grepping only the name you would have used. Search the synonyms.
- Reporting the search when it found nothing.
- Asserting that a vendor or internal tool exists. Outside the codebase you are asking, not finding.
- Reusing something whose error handling or validation differs from what this path needs.
- Treating a utility in a different package boundary as reusable when importing across that boundary is not something the project does.
