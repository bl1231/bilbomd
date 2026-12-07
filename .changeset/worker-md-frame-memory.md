---
'@bilbomd/worker': patch
---

Fix OpenMM MD runs on large structures being OOM-killed. MD frames waiting to be written as PDB files are now held as float32 arrays instead of lists of OpenMM Vec3 objects, about 9× less memory (~0.4 GB instead of ~3–5 GB per Rg run for a ~53k-atom system). Dmax is now computed in row blocks, so it no longer allocates a full N×N×3 array on every report.
