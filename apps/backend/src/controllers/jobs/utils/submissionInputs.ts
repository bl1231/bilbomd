import type { Request, Response } from 'express'
import type { IOpenMMLigand, IUser } from '@bilbomd/mongodb-schema'
import fs from 'fs-extra'
import { resolveLigands } from '../../../services/ligands/resolveLigands.js'
import { LigandInputError } from '../../../services/ligands/sdf.js'
import { parseMdEngine } from './mdEngine.js'
import { prepareResubmission } from './resubmission.js'
import { serverFile } from './serverFiles.js'

// Run after authentication or the anonymous quota check and before counting,
// storing or queueing a job. Only server-resolved ligands reach the handlers.
export const prepareSubmissionInputs = async (
  req: Request,
  res: Response,
  jobDir: string,
  user?: IUser
): Promise<IOpenMMLigand[] | null> => {
  const mode = req.body.bilbomd_mode
  const files = req.files as Record<string, Express.Multer.File[]>
  const uploads = files?.sdf_files ?? []
  try {
    const reused = ['pdb', 'crd_psf', 'auto', 'sans'].includes(mode)
      ? await prepareResubmission(req, user, jobDir)
      : undefined
    if (reused && !reused.ok) {
      await fs.remove(jobDir)
      res.status(reused.status).json({ message: reused.message })
      return null
    }
    if (req.body.ligands !== undefined || req.body.sdf_files !== undefined) {
      throw new LigandInputError(
        'Send SDF files as multipart uploads in sdf_files.'
      )
    }
    if (!['pdb', 'auto', 'sans'].includes(mode)) {
      if (uploads.length)
        throw new LigandInputError(
          'SDF files require Classic PDB, Auto or SANS with OpenMM.'
        )
      return []
    }
    const structure =
      files?.pdb_file?.[0] ?? serverFile(req, jobDir, 'pdb_file')
    // Missing or invalid structure files are reported by the normal schema.
    if (
      !structure ||
      !/\.(pdb|cif)$/i.test(structure.originalname) ||
      structure.size > (mode === 'sans' ? 20_000_000 : 10_000_000)
    )
      return []
    return await resolveLigands({
      jobDir,
      structure,
      uploads,
      engine: parseMdEngine(req.body.md_engine),
      previous: reused?.previous
    })
  } catch (error) {
    if (!(error instanceof LigandInputError)) throw error
    await fs.remove(jobDir)
    res.status(error.status).json({
      message: error.message,
      errors: [
        { path: 'sdf_files', message: error.message, resname: error.resname }
      ]
    })
    return null
  }
}
