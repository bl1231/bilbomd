---
'@bilbomd/worker': minor
'@bilbomd/mongodb-schema': patch
---

Allow OpenMM jobs to declare locally resolved ligands. The worker uses the job's SDF files to restore ligand bonds and hydrogens, skips external lookups, and reports preparation failures on local and NERSC runs.
