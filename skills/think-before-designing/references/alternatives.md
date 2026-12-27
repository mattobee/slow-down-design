# Compare alternatives

The need is unproven when nothing in the request, ticket, conversation or project shows people need it, and any **Evidence** line you wrote with the problem says "none found". The **Check** line describes how to judge success, not whether people need the design.

- Compare different ways to respond to the need. Variations on the same approach count as one option. Don't invent options to make the list longer.
- Include at least one option to change nothing, change a default, the wording or a process, remove something, or make something that is not an interface.
- If an existing feature or process can itself meet the need, compare it as an option. If an existing component or pattern is only how you'd deliver an option, name it and say how it affects that option's cost or trade-off; don't list it as another option. Report each relevant reuse finding once, here in the comparison. You don't need to build anything to compare options.
- If the need is unproven, make one option the cheapest test of the idea: a manual process behind the scenes, a prototype, a button that only records interest, or a release to a small group.
- Give every option a cost, including "change nothing". Count anything new someone has to maintain, such as screens, components, code or dependencies.
- Dropping accessibility, security, validation at trust boundaries, or error handling that prevents data loss does not make an option cheaper.

Write:

**Options:**
1. Option: cost, gives up what
2. ...

**Recommended:** which option you recommend and why, until the user explicitly picks an option. Use this label even if you carry on without asking.

Use **Chosen:** instead only for the option the user explicitly picked. Name it and say why.

If the need is unproven, include the result that would justify the full version on that same line.

## Sketching two options

Route sketches by what the user asked you to produce, not merely whether the terminal is in a Git repository. Only create sketches when the user picks that opt-in choice while waiting or explicitly asks to sketch two options side by side; if the user asked you to wait after the angles, still wait before creating them. Never create sketches unasked or when running unattended. Whenever an explicit sketch request cannot be fulfilled (unattended run, fewer than two eligible options, not a Git repository or worktree setup fails for code, or no connected design tool for a mock-up), stop after the angle blocks and say why in one line instead of creating or editing files or frames.

### Code (changes to a codebase in a Git repository, with at least two code options)

- When waiting, include an opt-in choice (not recommended) to sketch two named options in separate temporary Git worktrees.
- Leave the main checkout untouched. Create two fresh temporary worktrees and branches from `HEAD`, using your client's worktree tool or `git worktree add` (if uncommitted changes affect the sketch, flag that and ask before branching from `HEAD`); if setting up either fails, remove any clean worktree you just created before deleting its temporary branch.
- Commit each rough sketch on its temporary branch (for instance, a wording or default change alongside a new control or screen), without cutting accessibility, security, validation at trust boundaries or error handling that prevents data loss on what gets kept.
- Tell the user where each sketch lives and how to run or open both side by side (using separate ports if both run a local server), then wait for them to choose.
- Once they choose, apply or finish the chosen option on their working branch if they want it there, then remove any clean temporary worktree no longer needed (`git worktree remove`) and delete temporary branches whose work is transferred or explicitly discarded (`git branch -d`, using `-D` only once transferred or explicitly discarded). Ask first before removing a worktree that has modified, untracked or ignored user files (such as `.env` or local data), or deleting a branch with unmerged work the user has not explicitly asked to discard.

### Mock-up or design file (in a connected design tool such as Figma, with at least two drawable options)

- Never offer or create Git worktrees for a mock-up or design file (including a local HTML or SVG mock-up), even inside a Git repository.
- When waiting, include an opt-in choice (not recommended) to draw rough sketches of two named options as separate frames side by side on the canvas.
- Leave existing frames untouched, draw both rough frames side by side (keeping what can be drawn accessible and adding no notes to the design), tell the user where to find them, and wait for them to choose. Remove the unused frame once they choose only if they ask.

### Plan, spec, brief, copy or prose (in chat or a document file, even inside a Git repository)

- Never offer or create separate sketches or Git worktrees; the **Options** block already compares them.
