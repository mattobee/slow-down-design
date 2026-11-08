---
name: checking-what-exists
description: >
  Searches the codebase for an existing implementation before a new one is written. Use when a
  request asks to add or create a component, helper, utility, hook, type, endpoint, migration,
  config option or test fixture, or when the user says "write a function that" or "we need a
  component for". Skip when the user has named the file to change, or the work is editing
  something that already exists.
license: MIT
---

# Checking what exists

Agents build the near-duplicate because they cannot see the rest of the codebase. This looks
first. If nothing comparable turns up, carry on and say nothing.

## Search

Search before writing, not after. A second implementation is cheap to create and expensive to
own, because the two drift and the bug gets fixed in one of them.

Three passes, in this order, stopping at the first that finds something:

1. **Name.** Grep for the thing's likely names, including the words a different author would
   have chosen. A date formatter may be `formatDate`, `toDisplayDate`, `humanizeDate` or
   `prettyDate`.
2. **Shape.** Grep for the signature or the call site rather than the name: the argument types,
   the returned shape, the route pattern, the table name.
3. **Neighbourhood.** List the directory where this would belong and read its index or barrel
   file. Conventions cluster, so the answer is usually filed next to where you were about to
   write.

Check the dependency manifest too. A package already installed often carries the thing, and
adding a second library to do what an installed one does is the same duplication one level up.

## When something exists

Use it the way the surrounding code uses it. If it almost fits, extend it in place rather than
copying it, and say in one line what you changed and why the original shape was not enough.

If it fits badly enough that extending it would distort it, say so and write the new one, naming
the existing thing and the difference. That sentence is what stops the next person repeating
this search.

## Output

One line when something exists: what you found, where, and whether you used or extended it.
Silence when nothing does. No report of a successful search.

If this request has already been paused once for a different reason, add one line here
rather than a section. Several pauses on one request is the thing that gets a plugin removed.

## Never trade away

Reuse stops at behaviour. Code that is close in shape but different in validation, error
handling, accessibility or security is not the same code, and bending one to serve both is how
those protections get dropped from the path that needed them.

## Gotchas

These are predicted, not yet observed in evals. Revise once there is eval evidence.

- Grepping only the name you would have used. Search the synonyms.
- Reporting the search when it found nothing. Silence is the output.
- Reusing something whose error handling or validation differs from what this path needs.
- Treating a utility in a different package boundary as reusable when importing across that
  boundary is not something the project does.
