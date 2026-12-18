import fs from 'node:fs/promises'
import path from 'node:path'
import axios from 'axios'
import {
  CARBOHYDRATE_RESIDUES,
  CHARMM36_BACKBONE_RESIDUES,
  RCSB_COFACTORS,
  MAX_LIGANDS,
  MAX_SDF_BYTES,
  scanLigandSites
} from '@bilbomd/bilbomd-types'
import type { IOpenMMLigand } from '@bilbomd/mongodb-schema'
import type { MDEngine } from '../../controllers/jobs/utils/mdEngine.js'
import { LigandInputError, validateSdf } from './sdf.js'

export const rcsbLigandLookupsEnabled = () =>
  ['true', '1', 'yes'].includes(
    (process.env.ALLOW_RCSB_LIGAND_LOOKUPS ?? 'true').trim().toLowerCase()
  )

export interface PreviousLigands {
  directory: string
  ligands: IOpenMMLigand[]
}

interface LigandSubmission {
  jobDir: string
  engine: MDEngine
  structure: Express.Multer.File
  uploads: Express.Multer.File[]
  previous?: PreviousLigands
}

const uploadNames = (uploads: Express.Multer.File[]) => {
  const byName = new Map<string, Express.Multer.File>()
  for (const file of uploads) {
    const name = /^([a-z0-9]{1,3})\.sdf$/i
      .exec(file.originalname)?.[1]
      .toUpperCase()
    if (!name)
      throw new LigandInputError(
        'Name each SDF after its residue (for example, GDP.sdf).'
      )
    if (byName.has(name))
      throw new LigandInputError(`Supply only one SDF for ${name}.`, 400, name)
    if (file.size > MAX_SDF_BYTES)
      throw new LigandInputError(`${name}.sdf exceeds 1 MB.`, 413, name)
    byName.set(name, file)
  }
  return byName
}

const readSdf = async (file: string, name: string) => {
  const stats = await fs.lstat(file).catch(() => undefined)
  if (!stats?.isFile())
    throw new LigandInputError(
      `The original SDF for ${name} is unavailable. Upload ${name}.sdf again.`,
      410,
      name
    )
  if (stats.size > MAX_SDF_BYTES)
    throw new LigandInputError(`${name}.sdf exceeds 1 MB.`, 413, name)
  return fs.readFile(file, 'utf8')
}

const downloadKnownCofactor = async (name: string) => {
  if (!RCSB_COFACTORS.has(name) || !rcsbLigandLookupsEnabled()) {
    throw new LigandInputError(
      `Upload ${name}.sdf for residue ${name}.`,
      400,
      name
    )
  }
  try {
    const { data } = await axios.get<string>(
      `https://files.rcsb.org/ligands/download/${name}_ideal.sdf`,
      {
        timeout: 5000,
        maxRedirects: 0,
        maxContentLength: MAX_SDF_BYTES,
        responseType: 'text'
      }
    )
    return data
  } catch {
    throw new LigandInputError(
      `Could not retrieve ${name} from RCSB. Upload ${name}.sdf to continue.`,
      400,
      name
    )
  }
}

// Only the server can supply filenames/provenance in the worker's ligand list.
// An explicit empty list also disables PDBFixer and legacy worker downloads.
export const resolveLigands = async ({
  jobDir,
  engine,
  structure,
  uploads,
  previous
}: LigandSubmission): Promise<IOpenMMLigand[]> => {
  const byName = uploadNames(uploads)
  const text = await fs.readFile(structure.path, 'utf8')
  const { residues, ligands, ambiguous, covalent } = scanLigandSites(
    text,
    structure.originalname.toLowerCase().endsWith('.cif')
  )
  if (ambiguous) {
    throw new LigandInputError(
      `Residue name ${ambiguous} is also used outside the ligand. Give the ligand a distinct name.`,
      400,
      ambiguous
    )
  }
  if (covalent) {
    throw new LigandInputError(
      `Covalently bound ligand ${covalent} is unsupported.`,
      400,
      covalent
    )
  }
  const sites = Map.groupBy(ligands, (site) => site.resname)
  if (sites.size > MAX_LIGANDS)
    throw new LigandInputError(
      `At most ${MAX_LIGANDS} different ligand names are supported.`
    )
  if (engine !== 'OpenMM' && (sites.size || uploads.length)) {
    throw new LigandInputError(
      'Jobs with SDF ligands require the OpenMM engine.'
    )
  }
  if (
    sites.size &&
    [...residues].some((r) => CHARMM36_BACKBONE_RESIDUES.has(r)) &&
    ![...residues].some((r) => CARBOHYDRATE_RESIDUES.has(r))
  ) {
    throw new LigandInputError(
      'The selected CHARMM36 backbone is incompatible with GAFF2 ligands. Use an Amber-compatible model.'
    )
  }
  for (const name of byName.keys()) {
    if (!sites.has(name))
      throw new LigandInputError(
        `No matching free ligand for ${name}.sdf in the structure.`,
        400,
        name
      )
  }

  const resolved: IOpenMMLigand[] = []
  const pending: string[] = []
  const save = async (
    name: string,
    data: string,
    source: IOpenMMLigand['source']
  ) => {
    validateSdf(data, name, sites.get(name)!)
    const filename = name + '.sdf'
    await fs.writeFile(path.join(jobDir, filename), data, { flag: 'wx' })
    resolved.push({ resname: name, sdf_file: filename, source })
  }

  // Reject missing and mismatched local inputs before any external call.
  for (const name of sites.keys()) {
    if (!/^[A-Z0-9]{1,3}$/.test(name))
      throw new LigandInputError(
        'Use uppercase PDB residue names of one to three letters or digits.'
      )
    const upload = byName.get(name)
    const original = previous?.ligands.find((l) => l.resname === name)
    if (upload) {
      await save(name, upload.buffer.toString('utf8'), 'user')
    } else if (previous && original) {
      if (!/^[\w.-]+\.sdf$/i.test(original.sdf_file))
        throw new LigandInputError(
          `Invalid stored SDF name for ${name}.`,
          400,
          name
        )
      const data = await readSdf(
        path.join(previous.directory, original.sdf_file),
        name
      )
      await save(name, data, original.source)
    } else if (!RCSB_COFACTORS.has(name) || !rcsbLigandLookupsEnabled()) {
      throw new LigandInputError(
        `Upload ${name}.sdf for residue ${name}.`,
        400,
        name
      )
    } else {
      pending.push(name)
    }
  }
  const downloads = await Promise.all(pending.map(downloadKnownCofactor))
  for (const [i, name] of pending.entries())
    await save(name, downloads[i], 'rcsb')
  return resolved
}
