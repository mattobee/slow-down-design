# Live page checks

- If a browser tool can open the running page, check it at a phone width (about 390px) and a desktop width (about 1280px), unless the user names other widths, and mention the widths checked.
- In that browser, check 400% zoom, the live accessibility tree (names, roles and states), and keyboard tab order and visible focus.
- On a running page, use test data, and stop before any action that could send a message, make a payment, charge someone or change real records (including controls whose effect is not yet verified), unless isolated against a local stub or the user has said it is safe.
- Check whether typed input survives a failed or offline submission only when safe to try (against a local stub or intercepted request that cannot send or replay later).
- Keep defects confirmed directly from the source or spec under Problems; list checks that only a live browser could settle (such as rendered phone and desktop layout, 400% zoom, live accessibility tree, focus path or failed-submit behaviour) under Unknowns when not tried.
