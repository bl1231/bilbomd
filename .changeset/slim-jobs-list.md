---
'@bilbomd/backend': patch
---

Leave MultiFoXS ensembles out of the `GET /jobs` list response, which cuts it from ~47 MB to a few MB for 246 jobs and speeds up the Jobs page. The job detail endpoint still returns them (#1362).
