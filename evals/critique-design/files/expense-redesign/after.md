# Expense claim flow (redesign)

## Claims list

- Lists previous claims. If the engineer has no claims yet, the list area is blank.

## Step 1: Allowance and receipt

- Shows remaining monthly allowance (e.g. "Remaining allowance: £140.00") and receipt reference number.
- Upload receipt photo.
- Action: "Next".

## Step 2: Claim details

- Fields: Amount, Category, Department cost code (required), Line manager employee ID (required).
- Actions: "Next", "Back". (No "Save draft" or "Cancel" action; `Ctrl+Enter` submit shortcut removed.)

## Step 3: Check and submit

- Asks the engineer to confirm the claim fits within their monthly allowance and re-enter the receipt reference number. Does not display the remaining allowance or receipt reference number from Step 1.
- Action: "Submit claim", "Back".
- If the amount exceeds the remaining allowance, shows "Over allowance" and clicking "Back" clears all fields in Steps 1 and 2.
- If the mobile connection drops during upload, the submission fails and returns the engineer to an empty Step 1 form.
