---
'@bilbomd/worker': patch
---

Fix OpenMM MD runs on large structures being OOM-killed. MD frames waiting to be written as PDB files are now spooled to a binary file in the job directory instead of held in memory as lists of OpenMM Vec3 objects, so memory no longer grows with system size or run length (previously ~3–5 GB per Rg run for a ~53k-atom system). Dmax is now computed in row blocks, so it no longer allocates a full N×N×3 array on every report.
