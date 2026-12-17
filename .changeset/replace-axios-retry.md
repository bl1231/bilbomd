---
'@bilbomd/worker': patch
'@bilbomd/ui': patch
---

Limit automatic retries to NERSC requests and avoid resubmitting jobs after a lost response. Remove the deprecated axios-retry dependency from the worker and UI.
