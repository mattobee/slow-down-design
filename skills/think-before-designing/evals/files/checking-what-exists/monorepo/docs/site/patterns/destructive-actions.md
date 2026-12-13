# Destructive actions

Use this pattern before anything is deleted or removed for good.

1. Open a `Sheet` titled with the question, naming the thing: "Delete <name>?"
2. In the body, say what will be lost and for whom. For shared things, say it is lost for everyone, for example: "Its files and history are deleted for everyone. This cannot be undone."
3. For anything other people also use, such as a project or a team, add a `TextField` asking the person to type its name. Keep the destructive button disabled until the text matches.
4. Put focus on Cancel when the sheet opens.
5. Label the destructive button with the action ("Delete project"), never "OK" or "Yes".
6. If it fails, keep the sheet open and show an `Alert` with tone `error`.
