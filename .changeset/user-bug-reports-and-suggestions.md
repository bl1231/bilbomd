---
'@bilbomd/ui': minor
'@bilbomd/backend': minor
'@bilbomd/mongodb-schema': minor
'@bilbomd/bilbomd-types': minor
---

Add "Report a bug" and "Suggest an idea" buttons to the header, next to the account menu. Bug reports include browser details and this visit's failed requests and page errors, and the dialog shows exactly what will be sent first. Reports are saved in a new `userreports` collection and emailed to staff (`BILBOMD_STAFF_EMAILS`, or every active Admin when that is unset), with replies going to the user. Admins can page through, annotate, close, and reopen them in a new "User feedback" section of the Admin panel.
