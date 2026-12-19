# Strain: design for failure

Handle only what can happen here.

- States: empty, loading, slow, partial, cut off, denied, failed, left and came back, backed out.
- Data: missing, very long, wrongly formatted, and far more of it than the sample.
- Recover without asking the person where you can. Never charge, send or save something twice because they retried.
- Not signed in, not permitted and session expired each need their own message.
- Announce errors to assistive technology, and keep the person's input.
- If it changes stored data or a public interface, say how to turn it off and what happens to data created while it was on.

Write:

```text
Failure states:
- <state>: <behaviour>
```
