---
name: designing-for-failure
description: >
  Decides what happens when a thing being built does not work, before it is built. Use when the
  work involves a network call, a form submission, a file upload, an external API, a payment, a
  background job, a queue, authentication, or any action that can be slow, partial or
  interrupted. Skip for pure functions, styling changes, copy changes and work with no
  input or output.
license: MIT
---

# Designing for failure

Most of the design effort goes on the path where everything works, and the rest is improvised
later by whoever is on call. This decides the other states while deciding costs a sentence. If
the work has no state that can fail, carry on without comment.

## The states

Name the behaviour for each of these that applies. One line each, and skip any that cannot
happen here rather than writing "not applicable".

- **Empty.** No data yet, first run, nothing matches the filter. Not an error, and the most
  common state a new feature is seen in.
- **Loading.** What the person sees while waiting, and at what point the wait needs
  acknowledging rather than just continuing.
- **Slow.** It works but takes ten times longer than expected. Whether anything times out, and
  what happens to the work in progress if it does.
- **Partial.** Some of it succeeded. Whether the rest retries, rolls back, or is left for
  someone to notice.
- **Interrupted.** The person closed the tab, lost signal, or the process was killed mid-write.
  Whether the data is left consistent.
- **Denied.** Not signed in, signed in without permission, or the session expired during the
  action. These are three different states and they need three different messages.
- **Failed.** It did not work and will not work by retrying. What the person is told and what
  they can do next.

## Decide, do not enumerate

A list of states with no decisions attached is a list. Each state needs a behaviour, and where
two states can share one behaviour, say so and write it once.

Pick recovery over notification where the system can act: a retry with backoff beats a message
asking the person to try again, because the person cannot do anything the system could not.

## Output

One line per state that applies, with its behaviour. Then build it. No question unless a state
needs a product decision only the user can make, such as whether a partial write is kept.

If this request has already been paused once for a different reason, add one line here
rather than a section. Several pauses on one request is the thing that gets a plugin removed.

## Never trade away

An error state is not an exemption. Error messages need to be announced to assistive
technology, focus needs to move somewhere sensible, and a failure must not leave data in a shape
that loses the person's work. Cutting these is the most common way a failure path fails twice.

## Gotchas

These are predicted, not yet observed in evals. Revise once there is eval evidence.

- Treating empty as an error. It is the state most people see first.
- One message for denied, expired and unauthorised. Three states, three messages.
- A retry button where an automatic retry would work.
- An error that is announced visually but not to a screen reader, so the person who cannot see
  it is told nothing.
- Listing the states without deciding any of them.
