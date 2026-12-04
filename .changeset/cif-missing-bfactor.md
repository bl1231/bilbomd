---
'@bilbomd/worker': patch
'@bilbomd/ui': patch
'@bilbomd/mongodb-schema': patch
'@bilbomd/bilbomd-types': patch
---

Accept mmCIF uploads that lack the optional `_atom_site.occupancy` / `_atom_site.B_iso_or_equiv` columns (filled with 1.0 / 0.0) instead of failing with a Biopython KeyError. CIF conversion now runs as a visible "Convert mmCIF to PDB" (`cif2pdb`) job step, on both the beamline and NERSC paths, and reports failures as one readable line instead of a Python traceback.
