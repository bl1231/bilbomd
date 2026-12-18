import { describe, expect, it } from 'vitest'
import { scanLigandSites } from '../ligandSites.js'
import { findSharedResidueNumbers } from '../structureFileChecks.js'

describe('scanLigandSites', () => {
  it('distinguishes internal bonds, coordination and symmetry copies in standalone mmCIF connections', () => {
    const model = `data_example
loop_
_atom_site.group_PDB
_atom_site.label_comp_id
_atom_site.auth_seq_id
HETATM GDP 274
#
_struct_conn.conn_type_id covale
_struct_conn.ptnr1_label_comp_id GDP
_struct_conn.ptnr2_label_comp_id GDP
_struct_conn.ptnr1_symmetry ?
_struct_conn.ptnr2_symmetry 1_555
`
    expect(scanLigandSites(model, true).covalent).toBeUndefined()
    const linked = model.replace('1_555', '2_555')
    expect(scanLigandSites(linked, true).covalent).toBe('GDP')
    expect(
      scanLigandSites(linked.replace('covale', 'metalc'), true).covalent
    ).toBeUndefined()
  })
  it('handles numbered atom names in PDB files without element columns', () => {
    const input = 'HETATM    1 C1   LIG A   1       1.400   0.000   0.000'
    expect(scanLigandSites(input, false).ligands[0].atoms[0].element).toBe('C')
  })
  it('preserves every copy, ignores H and deduplicates reciprocal CONECT records', () => {
    const input = `HETATM    1  O1  LIG A 101       1.400   0.000   0.000  1.00  0.00           O
HETATM    2  C1  LIG A 101       0.000   0.000   0.000  1.00  0.00           C
HETATM    3  H1  LIG A 101       2.400   0.000   0.000  1.00  0.00           H
HETATM    4  C1  LIG B 101       0.000   1.000   0.000  1.00  0.00           C
HETATM    5  O1  LIG B 101       1.400   1.000   0.000  1.00  0.00           O
CONECT    1    2    2    3
CONECT    2    1
CONECT    4    5`
    const { ligands } = scanLigandSites(input, false)
    expect(ligands.map((l) => l.location)).toEqual(['A:101', 'B:101'])
    expect(ligands[0].atoms.map((a) => a.element)).toEqual(['O', 'C'])
    for (const site of ligands) expect(site.bonds).toEqual([[0, 1]])
  })
  it('uses mmCIF label names and author numbering, including insertion codes and alternate atoms', () => {
    const cif = `data_A
loop_
_atom_site.group_PDB
_atom_site.type_symbol
_atom_site.label_atom_id
_atom_site.label_comp_id
_atom_site.auth_comp_id
_atom_site.auth_asym_id
_atom_site.auth_seq_id
_atom_site.pdbx_PDB_ins_code
_atom_site.label_alt_id
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
HETATM C C1 GDP GXX X 99 A B 8 1 2
HETATM C C1 GDP GXX X 99 A A 4 1 2
HETATM C C1 GDP GXX X 99 B . 1 1 2
HETATM O O HOH HOH X 101 ? . 1 1 2
HETATM MG MG MG MG X 103 ? . 1 1 2
#`
    const { ligands } = scanLigandSites(cif, true)
    expect(ligands.map((s) => s.location)).toEqual(['X:99A', 'X:99B'])
    expect(ligands[0].resname).toBe('GDP')
    expect(ligands[0].atoms).toEqual([
      { name: 'C1', element: 'C', x: 4, y: 1, z: 2 }
    ])
  })
  it('distinguishes free bases from nucleotide aliases and modified amino acids', () => {
    const input = `HETATM    1  N1  ADE A   1       1.400   0.000   0.000  1.00  0.00           N
HETATM    2  C1' GUA A   2       0.000   0.000   0.000  1.00  0.00           C
HETATM    3  CA  PCA A   3       0.000   0.000   0.000  1.00  0.00           C`
    expect(scanLigandSites(input, false).ligands.map((l) => l.resname)).toEqual(
      ['ADE']
    )
  })
  it('includes job-local residue names in overlapping residue checks', () => {
    const text = 'ATOM      1  CA  ALA A   1\nHETATM    2  C1  LIG A   1'
    expect(findSharedResidueNumbers(text, new Set(['LIG']))).toEqual([
      'chain A residue 1 (ALA and LIG)'
    ])
  })
})
