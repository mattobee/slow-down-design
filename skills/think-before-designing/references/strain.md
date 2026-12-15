# Strain: design for failure

- States: empty, loading, slow, partial, cut off, denied, failed, left and came back, backed out. List only the ones that can happen.
- Data: missing, very long, wrongly formatted, and far more of it than the sample. Handle the ones that can happen.
- Recover without asking the person where you can. Never charge, send or save something twice because they retried.
- Not signed in, not permitted and session expired each need their own message.
- Errors are announced to assistive technology, and the person's input is kept.
- If it changes stored data or a public interface, say how to turn it off and what happens to data created while it was on.

Write:

```text
Failure states:
- <state>: <behaviour>
```
