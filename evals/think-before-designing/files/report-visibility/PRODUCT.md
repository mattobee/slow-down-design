# Support portal

Support leads use the accommodations report to follow up on requests. The report lists employees by name and includes their accommodation details. It's currently restricted to support leads. Staff outside that group sometimes get a report link but can't open it. There's no decision on whether those staff should see the report.

The portal reads `report.json`. The `visibility` field is `support-leads` or `anyone-with-link`, and takes effect the next time the config is deployed. The optional `menuHint` field is plain text shown next to the report link for people who already have access. It doesn't change access or show any report contents.
