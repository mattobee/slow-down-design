# Mismatch: look for barriers

A mismatch happens when what a design asks of someone doesn’t fit what they can do in that situation.

- Look for mismatches that could make the design harder or impossible to use. Consider sight, hearing, movement, attention and memory, reading and language, situation (one hand, in a hurry, bright light), and data about people (names, genders or addresses that do not fit the field). Start with the barriers that most affect what people can do.
- Describe who might encounter the barrier, what it stops them from doing or makes harder, and what would help.
- Fix what you can in this work. Say in one line what you could not. Don’t wait for research to fix known accessibility failures.
- Use relevant evidence you already have. If a barrier could keep people from doing something important and the evidence doesn’t tell you whether or how it would happen, suggest one small research activity with people likely to encounter it. Say what you’d learn and which decision it would inform. For a significant new product or feature, recommend doing this before committing to a direction if the answer could change it. Suggest the activity; don’t run it or add an approval step.
- Check these in code, or make them requirements in a plan or spec. In a mock-up, check what you can see and say the rest in your reply, such as focus order and accessible names:
  - every control works with a keyboard alone, in reading order, with visible focus
  - every control has a name and role a screen reader announces, and changes of state are announced
  - nothing is cut off or scrolls sideways at 400% zoom
  - nothing relies on colour alone, and text and controls stand out from their background

Write:

**Who it leaves out:**
- Who: cannot what. What you did about it
- If needed: what’s uncertain, and one way to check it with the people affected
