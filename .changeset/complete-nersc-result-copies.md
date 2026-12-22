---
'@bilbomd/worker': patch
---

Fix NERSC jobs delivering incomplete ensemble PDB files. Results are copied from Perlmutter scratch to CFS in parallel, checked, and retried if interrupted. A job whose results are incomplete is no longer packaged for download.
