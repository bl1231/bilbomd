import { parseCifAtomSite } from './cifUtils.js'
import { GAFF_COFACTORS, SUPPORTED_PDB_RESIDUES } from './pdbResidues.js'

export const MAX_SDF_BYTES = 1_000_000
export const MAX_LIGANDS = 10

// Submission lookups apply only to free cofactors. Keep the legacy set used
// by forms without ligand uploads separate. PDBFixer treats PCA as a modified
// amino acid, so it must stay in the polymer during ligand preparation.
export const RCSB_COFACTORS: ReadonlySet<string> = new Set([
  ...[...GAFF_COFACTORS].filter((name) => name !== 'PCA'),
  'ANP',
  'ACP',
  'AGS',
  'GDP',
  'GTP',
  'GMP',
  'GNP',
  'GCP',
  'GSP'
])

export interface LigandAtom {
  name: string
  element: string
  x: number
  y: number
  z: number
}

export interface LigandSite {
  resname: string
  location: string
  atoms: LigandAtom[]
  bonds: [number, number][]
}

const nucleotideAliases = new Set(['ADE', 'GUA', 'CYT', 'THY'])
export const CHARMM36_BACKBONE_RESIDUES = new Set([
  'SEP',
  'TPO',
  'PTR',
  'CYM',
  'CYSP'
])

/** Scan the same residue names the worker reads. Keep copies separate for SDF checks. */
export const scanLigandSites = (text: string, isCif: boolean) => {
  const residues = new Set<string>()
  const nonLigandNames = new Set<string>()
  const sites = new Map<string, LigandSite>()
  const alternates = new Map<string, { index: number; serial: string }>()
  const serials = new Map<string, { site: LigandSite; index: number }>()
  const links: string[] = []

  const add = (
    resname: string,
    hetero: boolean,
    location: string,
    serial: string,
    alt: string,
    atom: LigandAtom
  ) => {
    residues.add(resname)
    const candidate =
      hetero &&
      (nucleotideAliases.has(resname) || !SUPPORTED_PDB_RESIDUES.has(resname))
    if (
      CHARMM36_BACKBONE_RESIDUES.has(resname) ||
      (!RCSB_COFACTORS.has(resname) && !candidate)
    ) {
      nonLigandNames.add(resname)
      return
    }
    const key = resname + ' ' + location
    const site: LigandSite = sites.get(key) ?? {
      resname,
      location,
      atoms: [],
      bonds: []
    }
    sites.set(key, site)
    if (atom.element === 'H' || atom.element === 'D') return
    // Prefer conformer A, or the first available alternate.
    let index = site.atoms.length
    if (alt) {
      const atomKey = key + ' ' + atom.name
      const previous = alternates.get(atomKey)
      if (previous) {
        if (alt !== 'A') return
        index = previous.index
        serials.delete(previous.serial)
      }
      alternates.set(atomKey, { index, serial })
    }
    if (serial) serials.set(serial, { site, index })
    site.atoms[index] = atom
  }

  if (isCif) {
    const parsed = parseCifAtomSite(text)
    if (parsed) {
      const columns = new Map(parsed.columnNames.map((name, i) => [name, i]))
      for (const row of parsed.dataRows) {
        const field = (name: string) => {
          const value = row[columns.get(name) ?? -1]
          return !value || value === '?' || value === '.' ? '' : value
        }
        const chain = field('auth_asym_id') || field('label_asym_id')
        const seq = field('auth_seq_id') || field('label_seq_id')
        add(
          field('label_comp_id') || field('auth_comp_id'),
          field('group_PDB') === 'HETATM',
          chain + ':' + seq + field('pdbx_PDB_ins_code'),
          '',
          field('label_alt_id'),
          {
            name: field('label_atom_id') || field('auth_atom_id'),
            element: field('type_symbol').toUpperCase(),
            x: Number(field('Cartn_x') || NaN),
            y: Number(field('Cartn_y') || NaN),
            z: Number(field('Cartn_z') || NaN)
          }
        )
      }
    }
  } else {
    for (const line of text.split(/\r?\n/)) {
      if (line.startsWith('CONECT')) links.push(line)
      if (!line.startsWith('ATOM  ') && !line.startsWith('HETATM')) continue
      const atom = line.slice(12, 16)
      const element =
        line.slice(76, 78).trim() || atom.slice(0, 2).replace(/[^A-Za-z]/g, '')
      add(
        line.slice(17, 20).trim(),
        line.startsWith('HETATM'),
        line.slice(21, 22) + ':' + line.slice(22, 27).trim(),
        line.slice(6, 11).trim(),
        line.slice(16, 17).trim(),
        {
          name: atom.trim(),
          element: element.toUpperCase(),
          x: Number(line.slice(30, 38).trim() || NaN),
          y: Number(line.slice(38, 46).trim() || NaN),
          z: Number(line.slice(46, 54).trim() || NaN)
        }
      )
    }
    // CONECT is often reciprocal. Repeated targets can also encode bond order.
    const seen = new Set<string>()
    for (const line of links) {
      const from = serials.get(line.slice(6, 11).trim())
      if (!from) continue
      for (let i = 11; i < Math.min(line.length, 31); i += 5) {
        const to = serials.get(line.slice(i, i + 5).trim())
        if (!to || from.site !== to.site) continue
        const low = Math.min(from.index, to.index)
        const high = Math.max(from.index, to.index)
        const key =
          from.site.resname + ' ' + from.site.location + ' ' + low + '-' + high
        if (seen.has(key)) continue
        seen.add(key)
        from.site.bonds.push([low, high])
      }
    }
  }

  // CHARMM nucleic acid aliases can also be names of free bases.
  const ligands = [...sites.values()].filter((site) => {
    if (
      !nucleotideAliases.has(site.resname) ||
      !site.atoms.some((atom) => atom.name === "C1'" || atom.name === 'C1*')
    )
      return true
    nonLigandNames.add(site.resname)
    return false
  })
  // The worker applies one definition to every occurrence of a name.
  const ambiguous = ligands.find((site) =>
    nonLigandNames.has(site.resname)
  )?.resname
  return { residues, ligands, ambiguous }
}
