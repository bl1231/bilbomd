import { CanonizerUtil, Molecule } from 'openchemlib'
import type { LigandSite } from '@bilbomd/bilbomd-types'

const MAX_ATOMS = 999

export class LigandInputError extends Error {
  readonly status: number
  readonly resname?: string
  constructor(message: string, status = 400, resname?: string) {
    super(message)
    this.status = status
    this.resname = resname
  }
}

// The PDB need not contain bond orders or hydrogens. Compare canonical
// element-labelled heavy-atom graphs, leaving chemistry and GAFF2 to the worker.
const connectivity = (elements: number[], edges: [number, number][]) => {
  const graph = new Molecule(elements.length, Math.max(1, edges.length))
  for (const element of elements) graph.addAtom(element)
  for (const [i, j] of edges) {
    if (i === j || graph.addBond(i, j) < 0) throw new Error('Invalid bond')
  }
  return CanonizerUtil.getIDCode(graph, CanonizerUtil.NOSTEREO)
}

const parseSdf = (text: string) => {
  const lines = text.split(/\r?\n/)
  const end = lines.findIndex((line) => /^M  END\s*$/.test(line))
  const separator = lines.findIndex((line) => line.trim() === '$$$$')
  if (
    end < 4 ||
    separator < end ||
    lines.slice(end + 1, separator).some((line) => /^M  END\s*$/.test(line)) ||
    lines.slice(separator + 1).some((line) => line.trim()) ||
    text.includes('\0') ||
    text.includes('\uFFFD')
  )
    throw new Error('Expected one SDF record')
  const counts = lines[3]
  const v3 = /V3000\s*$/.test(counts)
  const fields = v3
    ? lines
        .find((line) => line.startsWith('M  V30 COUNTS '))
        ?.split(/\s+/)
        .slice(3, 5)
    : [counts.slice(0, 3), counts.slice(3, 6)]
  const atoms = Number(fields?.[0])
  const bonds = Number(fields?.[1])
  // Bound the parser's work before giving it the molecule's declared sizes.
  if (
    !Number.isInteger(atoms) ||
    atoms < 1 ||
    atoms > MAX_ATOMS ||
    !Number.isInteger(bonds) ||
    bonds < atoms - 1 ||
    bonds > 4 * atoms ||
    (!v3 && (!/V2000\s*$/.test(counts) || end < 4 + atoms + bonds))
  ) {
    throw new Error('Invalid counts')
  }

  const mol = Molecule.fromMolfile(lines.slice(0, end + 1).join('\n') + '\n')
  if (
    mol.getAllAtoms() !== atoms ||
    mol.getAllBonds() !== bonds ||
    mol.isFragment() ||
    mol.getFragments().length !== 1
  )
    throw new Error('Expected one connected molecule')
  const elements: number[] = []
  const indices = new Map<number, number>()
  for (let i = 0; i < atoms; ++i) {
    const element = mol.getAtomicNo(i)
    if (
      !element ||
      mol.isMetalAtom(i) ||
      ![mol.getAtomX(i), mol.getAtomY(i), mol.getAtomZ(i)].every(
        Number.isFinite
      )
    )
      throw new Error('Unsupported atom')
    if (element === 1) continue
    indices.set(i, elements.length)
    elements.push(element)
  }
  if (!elements.includes(6)) throw new Error('Expected an organic ligand')
  const edges: [number, number][] = []
  for (let b = 0; b < bonds; ++b) {
    const i = indices.get(mol.getBondAtom(0, b))
    const j = indices.get(mol.getBondAtom(1, b))
    if (i !== undefined && j !== undefined) edges.push([i, j])
  }
  return {
    atoms: elements.length,
    bonds: edges.length,
    id: connectivity(elements, edges)
  }
}

// Approximate single-bond radii (Å) for the common organic elements. When
// CONECT is incomplete, infer neighbours from the bound pose, never the SDF pose.
const radii: Record<string, number> = {
  B: 0.84,
  C: 0.76,
  N: 0.71,
  O: 0.66,
  F: 0.57,
  SI: 1.11,
  P: 1.07,
  S: 1.05,
  CL: 1.02,
  SE: 1.2,
  BR: 1.2,
  I: 1.39
}

const poseBonds = ({ atoms, bonds }: LigandSite, expected: number) => {
  if (bonds.length >= expected) return bonds
  const edges: [number, number][] = []
  for (let i = 0; i < atoms.length; ++i) {
    const a = atoms[i]
    for (let j = i + 1; j < atoms.length; ++j) {
      const b = atoms[j]
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
      if (d > 0.4 && d <= radii[a.element] + radii[b.element] + 0.4) {
        edges.push([i, j])
        if (edges.length > expected) return edges
      }
    }
  }
  if (bonds.some(([i, j]) => !edges.some(([x, y]) => i === x && j === y)))
    return []
  return edges
}

export const validateSdf = (
  text: string,
  resname: string,
  sites: LigandSite[]
) => {
  let reference
  try {
    reference = parseSdf(text)
  } catch {
    throw new LigandInputError(
      `Upload one valid, connected organic molecule for ${resname} as ${resname}.sdf (up to ${MAX_ATOMS} atoms).`,
      400,
      resname
    )
  }
  for (const site of sites) {
    const mismatch = new LigandInputError(
      `${resname}.sdf does not match the heavy atoms and bonds of ${resname} at ${site.location}.`,
      400,
      resname
    )
    if (site.atoms.length !== reference.atoms) throw mismatch
    const elements = site.atoms.map((a) => {
      if (!a.element || ![a.x, a.y, a.z].every(Number.isFinite)) throw mismatch
      return Molecule.getAtomicNoFromLabel(
        a.element[0] + a.element.slice(1).toLowerCase()
      )
    })
    const edges = poseBonds(site, reference.bonds)
    if (edges.length !== reference.bonds || elements.some((n) => !n))
      throw mismatch
    try {
      if (connectivity(elements, edges) !== reference.id) throw mismatch
    } catch {
      throw mismatch
    }
  }
}
