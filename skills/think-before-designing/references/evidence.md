# Evidence: decide how you'll know it works

- **Skip:** copy, messages, banners, layout, styling, internal code, and anything with no outcome for people to check.
- Before designing, write the check and what counts as passing for the person it is for. In code, that is a test or steps you can run here for what people are shown or left with. In a plan or spec, it is acceptance criteria someone can check once it is built.
- Cover the case most likely to be wrong, not only the happy path.
- In code, write the test with the code. Run it if you can, and say whether it passed. If you cannot run it, say so.
- If something rests on a guess rather than on what the request or the code says, name the guess.

Write:

```text
Check: <the test, steps or acceptance criteria, and what passes>
```
