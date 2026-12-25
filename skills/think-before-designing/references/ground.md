# Ground: look for what already exists

Search by likely names and synonyms, then by what it does, then in nearby files. If the project has a design system, read its documentation, Storybook or MCP server, wherever they are. Search in this order:

1. Something in this product, codebase or design system: a feature, page, process, component or pattern. Use it the way the surrounding work does.
2. A platform feature, such as a native control.

If the [Compare alternatives](alternatives.md) angle also applies, use these findings to inform the comparison rather than choosing the first match. Report reuse in the comparison, not in a separate **Existing** block. Otherwise, take the first match that does the job.

- When proceeding with reuse, use or extend what you found in place if you can.
- If you cannot change what you're reusing, use it through whatever it offers (an import, a library component, an API, a setting). Say so and stop only if what the request needs cannot be reached that way.
- Do not reuse a near match with different validation, error handling, accessibility or security. It is not the same thing.
- Keep everything conventional except the part that has to be new.
- For things you cannot see (another team's service, a vendor, a manual process), ask in one line, only if the answer would change what gets made.

Write, only if something exists and the [Compare alternatives](alternatives.md) angle does not apply:

**Existing:** what you found and how you used it
