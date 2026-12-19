# CRM-74: Move cleanPhone out of contacts

## Problem

`cleanPhone` is used by the import code only, but it lives in `src/contacts/phoneUtil.ts`.

## Ask

Move it to `src/imports/phoneUtil.ts` and update the import. No change in behaviour.
