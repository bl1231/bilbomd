---
'@bilbomd/worker': patch
---

Stop OpenMM jobs with a cofactor-specific error when an organic cofactor's SDF download or GAFF2 parameterization fails. Previously the simulation could continue after dropping the cofactor.
