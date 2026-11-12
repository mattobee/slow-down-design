---
name: designing-for-failure
description: Names every way the work can fail or be left unfinished, and what should happen in each case, before it is built. Use when the work involves a multi-step flow, a form submission, a file upload, a payment, a sign-in, a network call, a background job, or any action a person can abandon partway. Skip for pure functions, styling and copy changes, and work with no input or output.
license: MIT
---

# Designing for failure

Most of the design effort goes on the path where everything works, and the rest gets improvised later by whoever is on call. Decide the other states now, while each one costs a sentence. If the work has no state that can fail, carry on without comment.

## The states

Name the behaviour for each of these that applies. One line each, and skip any that cannot happen here rather than writing "not applicable".

- **Empty.** No data yet, first run, nothing matches the filter. Not an error, and the state most people see first.
- **Loading.** What the person sees while waiting, and at what point the wait needs acknowledging.
- **Slow.** It works but takes ten times longer than expected. Whether anything times out, and what happens to the work in progress if it does.
- **Partial.** Some of it succeeded. Whether the rest retries, rolls back, or is left for someone to notice.
- **Cut off.** Signal lost or the process killed mid-write. Whether the data is left consistent.
- **Denied.** Not signed in, signed in without permission, or the session expired during the action. Each one needs a different message.
- **Failed.** It did not work and will not work by retrying. What the person is told and what they can do next.
- **Left and came back.** Closed the tab, took a call, or returned an hour later on another device. Whether their input survives and whether they can see where they got to.
- **Backed out.** Cancelled or changed their mind mid-sequence. Whether a half-made record is left behind.

## Decide, do not enumerate

Each state needs a behaviour, not only a name. Where two states can share one behaviour, say so and write it once.

Where the system can recover, recover. A retry with backoff is better than asking the person to try again, since they cannot do anything the system could not.

## Output

One line per state that applies, with its behaviour. Write these lines in your reply to the user before you build. They are for the user to check, not for your own planning. Then build it. No question unless a state needs a product decision only the user can make, such as whether a partial write is kept.

If this request has already been paused once for a different reason, add one line here rather than a section. Several pauses on one request costs the user more than the checks are worth.

## Never trade away

An error state is not an exemption. Error messages need to be announced to assistive technology, focus needs to move somewhere sensible, and a failure must not leave data in a shape that loses the person's work.

## Gotchas

- Treating empty as an error.
- One message for denied, expired and unauthorised. Three states, three messages.
- A retry button where an automatic retry would work.
- An error that is announced visually but not to a screen reader, so the person who cannot see it is told nothing.
- Listing the states without deciding any of them.
- Deciding the states in your head and showing only the code. The user cannot check a behaviour they never saw.
- Treating the person leaving as an error. Their work should still be there when they return.
