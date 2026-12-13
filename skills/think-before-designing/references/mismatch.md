# Mismatch: name who can't use it

- Two or three mismatches, across sight, hearing, movement, attention and memory, reading and language, situation (one hand, in a hurry, bright light), and data about people (names, genders, addresses that do not fit the field).
- Say what the person cannot do, not that it is inaccessible. Name the person, not the standard.
- Fix what you can in this work. Say in one line what you could not.
- In code, check these. In a plan or spec, make them requirements:
  - every control works with a keyboard alone, in an order that matches the reading order, with visible focus
  - every control has a name and role a screen reader announces, and changes of state are announced
  - nothing is cut off or scrolls sideways at 400% zoom
  - nothing relies on colour alone

Write:

```text
Who it leaves out:
- <who>: cannot <what>. <what you did about it>
```
