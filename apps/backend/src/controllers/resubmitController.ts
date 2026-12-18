import { logger } from '../middleware/loggers.js'
import fs from 'fs-extra'
import path from 'path'
import { Job } from '@bilbomd/mongodb-schema'
import { Request, Response } from 'express'
import { getEnvVar } from '../config/config.js'

const uploadFolder = path.join(getEnvVar('DATA_VOL'))

const checkFiles = async (req: Request, res: Response) => {
  const { id } = req.params
  logger.info(`Checking files for job ID: ${id}`)
  if (!id) {
    res.status(400).json({ message: 'Job ID required.' })
    return
  }
  try {
    const job = await Job.findById(id)
    if (!job) {
      res.status(404).json({ message: 'Job not found.' })
      return
    }

    const fieldsToCheck: Record<string, string> = {
      psf_file: 'psf_file',
      crd_file: 'crd_file',
      pdb_file: 'pdb_file',
      const_inp_file: 'inp_file',
      data_file: 'dat_file',
      pae_file: 'pae_file',
      fasta_file: 'fasta_file'
    }
    const fileStatus: Record<string, boolean> = {}

    for (const [jobField, frontendField] of Object.entries(fieldsToCheck)) {
      const relPath = (job as unknown as Partial<Record<string, string>>)[
        jobField
      ]
      if (typeof relPath === 'string' && relPath.length > 0) {
        const absPath = path.join(uploadFolder, job.uuid, relPath)
        fileStatus[frontendField] = await fs.pathExists(absPath)
      }
    }

    const saved = job.openmm_parameters?.ligands ?? []
    if (saved.length) {
      const ligand_files: Record<string, boolean> = {}
      for (const { resname, sdf_file } of saved) {
        if (
          !/^[A-Z0-9]{1,3}$/.test(resname) ||
          !/^[\w.-]+\.sdf$/i.test(sdf_file)
        )
          continue
        const stats = await fs
          .lstat(path.join(uploadFolder, job.uuid, sdf_file))
          .catch(() => undefined)
        ligand_files[resname] = stats?.isFile() ?? false
      }
      res.status(200).json({ ...fileStatus, ligand_files })
      return
    }
    res.status(200).json(fileStatus)
  } catch (error) {
    logger.error(`Error checking files for job ${id}: ${error}`)
    res.status(500).json({ message: 'Internal server error' })
  }
}

export { checkFiles }
