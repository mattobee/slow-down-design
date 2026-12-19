# Mismatch: name who can't use it

- Name two or three mismatches, across sight, hearing, movement, attention and memory, reading and language, situation (one hand, in a hurry, bright light), and data about people (names, genders or addresses that do not fit the field).
- Say what the person cannot do, not what they need or that it is inaccessible. Name the person, not the standard.
- Fix what you can in this work. Say in one line what you could not.
- Check these in code, or make them requirements in a plan or spec. In a mock-up, check what you can see and write the rest as notes on the design, such as focus order and accessible names:
  - every control works with a keyboard alone, in reading order, with visible focus
  - every control has a name and role a screen reader announces, and changes of state are announced
  - nothing is cut off or scrolls sideways at 400% zoom
  - nothing relies on colour alone, and text and controls stand out from their background

Write:

```text
Who it leaves out:
- <who>: cannot <what>. <what you did about it>
```
