# Alternatives: design three, not one

The need is unproven when nothing in the request, ticket, conversation or project shows people need it, and any Evidence line you wrote says "none found".

- Give up to three options. Three versions of one screen are one option.
- At least one is to change nothing, change a default, the wording or a process, remove something, or make something that is not an interface.
- If something that already exists could do the job, make it one of the options.
- If the need is unproven, make one option the cheapest test of the idea: a manual process behind the scenes, a prototype, a button that only records interest, or a release to a small group.
- Give every option a cost, including "change nothing". Count anything new someone has to maintain, such as screens, components, code or dependencies.
- Dropping accessibility, security, validation at trust boundaries, or error handling that prevents data loss does not make an option cheaper.

Write:

**Options:**
1. Option: cost, gives up what
2. ...

**Chosen:** which and why; if the need is unproven, the result that would justify the full version

## Sketching two options in worktrees

Only create worktrees when the user picks that choice while waiting or explicitly asks to build or sketch two options to try side by side. If the user asked you to wait after the angles, still wait before creating them. Never spin up worktrees unasked or when running unattended; if an unattended run asks only for worktree sketches, stop after the angle blocks and say why instead of editing the main checkout.

- Leave the main checkout untouched. Create two fresh temporary worktrees and branches from `HEAD` (uncommitted changes in the main checkout are not included), using your client's worktree tool or `git worktree add`. If this folder is not a Git repository or creating either worktree fails, remove any empty worktree you just created and say so in one line instead of editing the main checkout.
- Keep each sketch rough enough to compare the experience (for instance, a wording or default change alongside a new control or screen), and never cut accessibility, security, validation at trust boundaries or error handling that prevents data loss on what gets kept.
- Tell the user where each sketch lives and how to run or open both side by side (using separate ports if both run a local server), then wait for them to choose.
- Once they choose, apply or finish the chosen option on their working branch if they want it there, then remove the temporary worktrees and branches that are no longer needed (`git worktree remove` and `git branch -d`, using `-D` only for the discarded sketch or once the chosen one is transferred). Never force-remove a worktree with modified or untracked files, or delete a branch with unmerged work the user did not ask to discard, without asking first.
