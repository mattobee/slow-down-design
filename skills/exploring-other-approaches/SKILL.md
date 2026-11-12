---
name: exploring-other-approaches
description: Offers different ways to meet a need, including at least one that is not an interface. Use when a request specifies a mechanism rather than an outcome, such as adding a page, integration, report or automation to solve something, or asks for options or a different approach. Skip for bug fixes, refactors, renames, and requests where options have already been compared.
license: MIT
---

# Exploring other approaches

A request usually arrives with a solution already attached. Check whether another way of meeting the need is better before building the named one. If the user has already compared options, or the request is a fix to something that exists, carry on without comment.

## Find the need

State what the request is for in one sentence, as a need rather than a thing. Not "a notification settings page" but "people get emails they did not ask for". Options can only differ if the need is stated without a mechanism inside it.

If the need is not recoverable from the request, the material you have, or the conversation, ask for it. That is the one question worth stopping for, because every option below depends on it and reading will not supply it.

## Generate options

Work down this list and take the first three that could meet the need. Lower-numbered entries cost less to build and less to maintain, so they are worth checking even when the request names something further down.

1. **Change nothing.** The need is already met elsewhere, or it is rare enough that current behaviour is acceptable. Say what leaving it costs.
2. **Change a default.** The need exists because the current default is wrong for most people.
3. **Change a process or a policy.** The need is created by how the work is done, not by missing software.
4. **Change something that already exists.** Extend a screen, setting or flow the product has.
5. **Build something that is not an interface.** A scheduled job, a rule, a webhook, a message, a document.
6. **Build the thing the request named.**

At least one of the three must come from 1 to 5. Three variations of one screen is a single option, and presenting them as a set hides that no alternative was considered.

## Output

Three options at most. One line each: what it is, what it costs, what it gives up. Then name the one you would build and why, in one more line. Write these lines in your reply to the user before you build. They are for the user to check, not for your own planning. Then build it.

Wait for the user only when the choice would be expensive to reverse, such as a data model, a public interface, a navigation structure, or anything that changes stored data. A choice that can be redone in an afternoon gets stated, not asked.

If this request has already been paused once for a different reason, add one line here rather than a section. Several pauses on one request costs the user more than the checks are worth.

## Never trade away

An option is not cheaper for dropping accessibility, security, validation at trust boundaries, or error handling that prevents data loss. If removing one of those is the only thing making an option cheap, leave the option out.

## Gotchas

- Rewording one idea three times. If two options would lead to the same thing, they are one option.
- Offering "change nothing" without saying what that costs. Without a cost it reads as a non-answer and gets dismissed.
- Treating the request's wording as the need. "Add a dashboard" names a mechanism; the need is underneath it.
- Asking the user to choose in order to look thorough. Pick and build.
- Weighing the options in your head and showing only the one you built. The user cannot question a choice they never saw.
