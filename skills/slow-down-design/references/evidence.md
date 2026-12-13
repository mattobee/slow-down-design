# Evidence: decide how you'll know it works

- **Skip:** copy, messages, banners, layout, styling, and anything with no logic to check.
- Before building or planning, write the check and what counts as passing. In code, that is a test or steps you can run here. In a plan or spec, it is acceptance criteria someone can check once it is built.
- Cover the case most likely to be wrong, not only the happy path.
- In code, write the test with the code. Run it if you can, and say whether it passed. If you cannot run it, say so.
- If something rests on a guess rather than on what the request or the code says, name the guess.

Write:

```text
Check: <the test, steps or acceptance criteria, and what passes>
```
