# Design system

Import components from `design-system/<Name>`.

## Button
Variants: `primary`, `secondary`, `danger`. Use `danger` for actions that destroy something.

## Dialog
A modal that blocks the page until the person chooses. Use for decisions that cannot be undone. Props: `title`, `confirmLabel`, `cancelLabel`, `onConfirm`, `onCancel`.

## InlineConfirm
Replaces the button with "Are you sure?" and two buttons in place, without a modal. Use for quick, low-risk confirmations in lists.

## Toast
A short message at the bottom of the screen that disappears after 5 seconds. Can carry an `undoLabel` and `onUndo`. Use to confirm an action has happened and let the person reverse it.

## Banner
A message across the top of the page that stays until dismissed. Use for things that affect the whole page.
