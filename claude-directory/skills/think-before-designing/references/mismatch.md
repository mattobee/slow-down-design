# Look for barriers

A mismatch happens when what a design asks of someone doesn’t fit what they can do in that situation.

- Look for mismatches that could make the design harder or impossible to use. Consider sight, hearing, movement, attention and memory, reading and language, situation (one hand, in a hurry, bright light), and data about people (names, genders or addresses that do not fit the field). Start with the barriers that most affect what people can do.
- Describe who might encounter the barrier, what it stops them from doing or makes harder, and what would help.
- Fix what you can in this work. Say in one line what you could not. Don’t wait for research to fix known accessibility failures.
- Use existing evidence. Use relevant accessibility context to identify user needs and barriers to check, and use documented test gaps to identify what still needs checking. A stated target, such as WCAG 2.2 Level AA, can inform what you check. Don't assume previous findings cover this design or skip any applicable checks. If a serious barrier is still uncertain, suggest one small study with people likely to encounter it. Name what to learn and which decision it could change. For significant new work, recommend doing it before choosing a direction. Suggest the study without running it or making it an approval step.
- Check these in code, or make them requirements in a plan or spec. In a mock-up, check what you can see and say the rest in your reply, such as focus order and accessible names:
  - every control works with a keyboard alone, in reading order, with visible focus
  - every control has a name and role a screen reader announces, and changes of state are announced
  - nothing is cut off or scrolls sideways at 400% zoom
  - nothing relies on colour alone, and text and controls stand out from their background

Write:

**Who it leaves out:**
- One bullet per change: who it helps, what gets in their way and what you did about it. Combine groups helped by the same change, including any saving in data or effort.
- If needed: what’s uncertain, and one way to check it with the people affected
