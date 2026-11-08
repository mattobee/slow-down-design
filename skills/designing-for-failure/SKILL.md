---
name: designing-for-failure
description: Names every way the work can fail or be left unfinished, and what should happen in each case, before it is built. Use when the work involves a network call, a form submission, a file upload, a payment, a background job, authentication, a multi-step flow, or any action a person can abandon partway. Skip for pure functions, styling and copy changes, and work with no input or output.
license: MIT
---

# Designing for failure

Most of the design effort goes on the path where everything works, and the rest is improvised later by whoever is on call. Decide the other states now, while deciding costs a sentence. If the work has no state that can fail, carry on without comment.

## When the system does not deliver

Name the behaviour for each of these that applies. One line each, and skip any that cannot happen here rather than writing "not applicable".

- **Empty.** No data yet, first run, nothing matches the filter. Not an error, and the most common state a new feature is seen in.
- **Loading.** What the person sees while waiting, and at what point the wait needs acknowledging rather than just continuing.
- **Slow.** It works but takes ten times longer than expected. Whether anything times out, and what happens to the work in progress if it does.
- **Partial.** Some of it succeeded. Whether the rest retries, rolls back, or is left for someone to notice.
- **Cut off.** Signal lost or the process killed mid-write. Whether the data is left consistent.
- **Denied.** Not signed in, signed in without permission, or the session expired during the action. These are three different states and they need three different messages.
- **Failed.** It did not work and will not work by retrying. What the person is told and what they can do next.

## When the person does not finish

The sequence not completing is as ordinary as the system breaking, and it is the half that gets left out. None of these is an error.

- **Left and came back.** Closed the tab, took a call, or returned an hour later on a different device. Whether their input survives, whether they can see where they got to, and whether they have to start again.
- **Backed out.** Cancelled, pressed back, or changed their mind mid-sequence. Whether a half-made record is left behind for someone to find later.
- **Did it twice.** Double submit, a refresh, or two tabs open on the same thing. Whether the second one creates a second thing.
- **Entered something the field will not take.** Whether they find out before submitting or after, and whether the rest of their input survives the correction.

## Decide, do not enumerate

A list of states with no decisions attached is a list. Each state needs a behaviour, and where two states can share one behaviour, say so and write it once.

Pick recovery over notification where the system can act: a retry with backoff beats a message asking the person to try again, because the person cannot do anything the system could not.

## Output

One line per state that applies, with its behaviour. Then build it. No question unless a state needs a product decision only the user can make, such as whether a partial write is kept.

If this request has already been paused once for a different reason, add one line here rather than a section. Several pauses on one request costs the user more than the checks are worth.

## Never trade away

An error state is not an exemption. Error messages need to be announced to assistive technology, focus needs to move somewhere sensible, and a failure must not leave data in a shape that loses the person's work. Cutting these is the most common way a failure path fails twice.

## Gotchas

- Treating empty as an error. It is the state most people see first.
- One message for denied, expired and unauthorised. Three states, three messages.
- A retry button where an automatic retry would work.
- An error that is announced visually but not to a screen reader, so the person who cannot see it is told nothing.
- Listing the states without deciding any of them.
- Treating the person leaving as an error. Most abandonment is ordinary, and their work should still be there when they return.
