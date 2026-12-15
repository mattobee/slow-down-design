# Ground: look for what already exists

Search by likely names and synonyms, then by what it does, then in nearby files. If the project has a design system, read its documentation, its Storybook or its MCP server, wherever they are. Take the first of these that does the job:

1. Something in this product, codebase or design system: a feature, page, process, component or pattern. Use it the way the surrounding work does.
2. A platform feature, such as a native control, unless the project has its own component. Prefer the project's own component.

- If it exists and you can change it, use it or extend it in place, then carry on with the request.
- If it exists somewhere you cannot change, use it through whatever it offers (an import, an API, a setting). Say so and stop only if what the request needs cannot be reached that way.
- A near match with different validation, error handling, accessibility or security is not the same thing. Do not reuse it.
- Keep everything conventional except the part that has to be new.
- For things you cannot see (another team's service, a vendor, a manual process), ask in one line, only if the answer would change what gets made.
- Write nothing if nothing exists.

Write:

```text
Existing: <what you found and how you used it>
```
