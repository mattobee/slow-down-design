# Design for failure

Handle only what can happen here.

- Check for empty, loading, slow, partial, cut-off, denied and failed states, and what happens if someone leaves and comes back or backs out.
- Check for missing, very long or wrongly formatted data, and far more data than in the sample.
- Before someone commits to something like a booking or payment, make it clear what will happen. Afterward, distinguish what's complete, what's still pending and what they still need to do, where applicable. Don't say it's done before it is.
- Recover without asking the person where you can. Never charge, send or save something twice because they retried.
- Not signed in, not permitted and session expired each need their own message.
- Announce errors to assistive technology, and keep the person's input.
- If it changes stored data or a public interface, say how to turn it off and what happens to data created while it was on.

Write:

**Failure states:**
- State: behaviour
