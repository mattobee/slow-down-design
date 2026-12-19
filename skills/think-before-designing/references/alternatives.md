# Alternatives: design three, not one

The need is unproven when nothing in the request, ticket, conversation or project shows people need it, and any Evidence line you wrote says "none found".

- Give up to three options. Three versions of one screen are one option.
- At least one is to change nothing, change a default, the wording or a process, remove something, or make something that is not an interface.
- If something that already exists could do the job, make it one of the options.
- If the need is unproven, make one option the cheapest test of the idea: a manual process behind the scenes, a prototype, a button that only records interest, or a release to a small group.
- Give every option a cost, including "change nothing". Count anything new someone has to maintain, such as screens, components, code or dependencies.
- Dropping accessibility, security, validation at trust boundaries, or error handling that prevents data loss does not make an option cheaper.

Write:

```text
Options:
1. <option>: <cost>, gives up <what>
2. ...
Chosen: <which and why; if the need is unproven, the result that would justify the full version>
```
