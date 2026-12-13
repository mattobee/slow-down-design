# Strain: design for failure

- States: empty, loading, slow, partial, cut off, denied, failed, left and came back, backed out. List only the ones that can happen.
- Data: missing, very long, wrongly formatted, and far more of it than the sample. Handle the ones that can happen.
- Recover automatically where you can. Prefer a retry with backoff to a retry button, but retry only failures that are temporary, and never repeat a payment or write unless a repeat is safe (an idempotency key, or checking what happened first).
- Not signed in, not permitted and session expired each need their own message.
- Errors are announced to assistive technology, and the person's input is kept.
- If it changes stored data or a public interface, say how to turn it off and what happens to data created while it was on.

Write:

```text
Failure states:
- <state>: <behaviour>
```
