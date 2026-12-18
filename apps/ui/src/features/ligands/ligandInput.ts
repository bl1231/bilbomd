import {
  CARBOHYDRATE_RESIDUES,
  CHARMM36_BACKBONE_RESIDUES,
  MAX_LIGANDS,
  MAX_SDF_BYTES,
  METAL_COFACTORS,
  RCSB_COFACTORS,
  scanLigandSites
} from '@bilbomd/bilbomd-types'
import type { ConfigResponse } from 'slices/configsApiSlice'

export interface LigandRow {
  name: string
  copies: number
  known: boolean
  saved?: 'user' | 'rcsb' | 'expired'
  file?: File
  error?: string
}

export interface LigandInput {
  structure?: File | string
  rows: LigandRow[]
  metals: string[]
  allowLookups: boolean
  problem?: string
}

export interface LigandForm {
  pdb_file: File | string
  md_engine: string
  bilbomd_mode?: string
  ligandInput?: LigandInput
}

// Absence of the flag on an older backend keeps the existing validation.
export const initialLigandInput = (
  config: ConfigResponse
): LigandInput | undefined =>
  config.enableOpenmmLigands === 'true'
    ? {
        rows: [],
        metals: [],
        allowLookups: config.allowRcsbLigandLookups === 'true'
      }
    : undefined

const summarize = (text: string, isCif: boolean) => {
  const { residues, ligands, ambiguous, covalent } = scanLigandSites(
    text,
    isCif
  )
  const copies = new Map<string, number>()
  for (const { resname } of ligands)
    copies.set(resname, (copies.get(resname) ?? 0) + 1)
  const rows: LigandRow[] = Array.from(copies, ([name, count]) => ({
    name,
    copies: count,
    known: RCSB_COFACTORS.has(name)
  }))
  const metals = [...residues].filter((name) => METAL_COFACTORS.has(name))
  let problem: string | undefined
  if (ambiguous)
    problem = `Give the ligand ${ambiguous} a distinct name. This name is also used by another residue.`
  else if (covalent)
    problem = `Covalently bound ligand ${covalent} is unsupported.`
  else if (rows.length > MAX_LIGANDS)
    problem = `A job can have at most ${MAX_LIGANDS} different ligand names.`
  else if (rows.some((row) => !/^[A-Z0-9]{1,3}$/.test(row.name)))
    problem =
      'Use one to three uppercase letters or digits for each ligand residue name.'
  else if (
    rows.length &&
    [...residues].some((name) => CHARMM36_BACKBONE_RESIDUES.has(name)) &&
    ![...residues].some((name) => CARBOHYDRATE_RESIDUES.has(name))
  ) {
    problem =
      'The CHARMM36 backbone in this structure is incompatible with GAFF2 ligands. Choose an Amber-compatible structure.'
  }
  return { rows, metals, problem }
}

// Formik revalidates the structure on every edit. Keep only the small
// per-residue summary and share the in-flight read with the structure field.
const scans = new WeakMap<File, Promise<ReturnType<typeof summarize>>>()
export const inspectStructure = (file: File) => {
  let scan = scans.get(file)
  if (!scan) {
    scan = file
      .text()
      .then((text) => summarize(text, /\.cif$/i.test(file.name)))
    scans.set(file, scan)
  }
  return scan
}

export const needsUpload = (row: LigandRow, allowLookups: boolean) =>
  !row.file &&
  (row.saved === 'expired' || (!row.saved && !(row.known && allowLookups)))

export const fileProblem = (file: File) => {
  if (!/\.sdf$/i.test(file.name))
    return 'Choose a file with the .sdf extension.'
  if (!file.size) return 'This file is empty. Choose a different SDF.'
  if (file.size > MAX_SDF_BYTES) return 'Choose an SDF of 1 MB or less.'
  return undefined
}

export const ligandProblem = (values: LigandForm) => {
  const input = values.ligandInput
  if (!input || !values.pdb_file || values.bilbomd_mode === 'crd_psf') return
  if (input.structure !== values.pdb_file)
    return 'Checking the structure for ligands…'
  if (input.problem) return input.problem
  if (input.rows.length && values.md_engine !== 'openmm')
    return 'Ligands require the OpenMM engine.'
  for (const row of input.rows) {
    if (row.error) return row.error
    if (needsUpload(row, input.allowLookups))
      return `Choose an SDF for ${row.name}.`
  }
}

export const validateLigands = (values: LigandForm) => {
  const issue = ligandProblem(values)
  return issue ? { ligandInput: issue } : {}
}

// Use the residue name as the multipart filename. Never send client-supplied
// provenance or carry a replacement across a change of structure.
export const appendLigands = (form: FormData, values: LigandForm) => {
  const input = values.ligandInput
  if (
    !input ||
    !values.pdb_file ||
    values.bilbomd_mode === 'crd_psf' ||
    values.md_engine !== 'openmm' ||
    input.structure !== values.pdb_file
  )
    return
  for (const { file, name } of input.rows) {
    if (file) form.append('sdf_files', file, name + '.sdf')
  }
}
