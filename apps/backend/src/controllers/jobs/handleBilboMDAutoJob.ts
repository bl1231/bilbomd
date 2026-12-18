import { logger } from '../../middleware/loggers.js'
import path from 'path'
import { queueJob } from '../../queues/bilbomd.js'
import {
  BilboMdAutoJob,
  IBilboMDAutoJob,
  IOpenMMLigand,
  IBilboMDSteps,
  JobStatus,
  StepStatus,
  IUser
} from '@bilbomd/mongodb-schema'
import { Request, Response } from 'express'
import { ValidationError } from 'yup'
import { AutoRgResults } from '../../types/bilbomd.js'
import { writeJobParams } from './utils/jobUtils.js'
import { spawnAutoRgCalculator } from './utils/autoRg.js'
import { AUTORG_HINTS, autoRgErrorResponse } from './utils/autoRgErrors.js'
import { autoJobSchema } from '../../validation/index.js'
import { buildOpenMMParameters } from './utils/openmmParams.js'
import { buildCHARMMParameters } from './utils/charmmParams.js'
import { config } from '../../config/config.js'
import { announceNewJob } from '../../services/announceNewJob.js'
import { isResubmitRequest } from './utils/resubmission.js'
import { serverFile } from './utils/serverFiles.js'
import { prepareSaxsDataFile, saxsDataError } from './utils/saxsData.js'
import { parseMdEngine } from './utils/mdEngine.js'

const uploadFolder = config.uploadDir

const handleBilboMDAutoJob = async (
  req: Request,
  res: Response,
  user: IUser | undefined,
  UUID: string,
  ctx: {
    ligands?: IOpenMMLigand[]
    accessMode: 'user' | 'anonymous'
    publicId?: string
    client_ip_hash?: string
  }
) => {
  try {
    // Reused files were already copied into jobDir by prepareResubmission
    const originalJobId: string | null = isResubmitRequest(req)
      ? req.body.original_job_id
      : null

    const md_engine = parseMdEngine(req.body.md_engine)
    logger.info(`Selected md_engine: ${md_engine}`)

    const { bilbomd_mode: bilbomdMode } = req.body

    let pdbFileName = ''
    let paeFileName = ''
    let datFileName = ''
    let pdbFile
    let paeFile
    let datFile

    const jobDir = path.join(uploadFolder, UUID)

    const files = req.files as { [fieldname: string]: Express.Multer.File[] }
    pdbFile = files['pdb_file']?.[0]
    paeFile = files['pae_file']?.[0]
    datFile = files['dat_file']?.[0]

    // Otherwise use a file the server placed in jobDir (example data or a
    // resubmission's reused file)
    if (!pdbFile) pdbFile = serverFile(req, jobDir, 'pdb_file')
    if (!paeFile) paeFile = serverFile(req, jobDir, 'pae_file')
    if (!datFile) datFile = serverFile(req, jobDir, 'dat_file')

    pdbFileName = pdbFile?.originalname.toLowerCase() ?? ''
    paeFileName = paeFile?.originalname.toLowerCase() ?? ''
    datFileName = datFile?.originalname.toLowerCase() ?? ''

    // Convert to Å⁻¹ and trim before AutoRg or validation read the file
    const saxsData = await prepareSaxsDataFile(datFile, req.body.q_units)
    if (!saxsData.ok) {
      return res.status(400).json(saxsDataError(saxsData.message))
    }

    logger.info(`PDB File: ${pdbFileName}`)
    logger.info(`PAE File: ${paeFileName}`)

    const autorgResults: AutoRgResults = await spawnAutoRgCalculator(
      jobDir,
      datFileName
    )

    // Collect data for validation
    const jobPayload = {
      title: req.body.title,
      bilbomd_mode: bilbomdMode,
      email: req.body.email,
      pdb_file: pdbFile,
      pae_file: paeFile,
      dat_file: datFile,
      q_units: req.body.q_units,
      rg: autorgResults.rg,
      rg_min: autorgResults.rg_min,
      rg_max: autorgResults.rg_max
    }

    // Validate
    try {
      await autoJobSchema.validate(jobPayload, {
        abortEarly: false,
        context: { ligandNames: new Set(ctx.ligands?.map((l) => l.resname)) }
      })
    } catch (validationErr) {
      if (validationErr instanceof ValidationError) {
        logger.warn('Auto job payload validation failed', validationErr)
        return res.status(400).json({
          message: 'Validation failed',
          errors: validationErr.inner?.map((err) => ({
            path: err.path,
            message: err.message
          }))
        })
      } else {
        throw validationErr
      }
    }

    let stepsInit: IBilboMDSteps

    if (md_engine === 'OpenMM') {
      stepsInit = {
        minimize: { status: StepStatus.Waiting, message: '' },
        initfoxs: { status: StepStatus.Waiting, message: '' },
        heat: { status: StepStatus.Waiting, message: '' },
        md: { status: StepStatus.Waiting, message: '' },
        foxs: { status: StepStatus.Waiting, message: '' },
        multifoxs: { status: StepStatus.Waiting, message: '' },
        results: { status: StepStatus.Waiting, message: '' },
        ...(ctx.accessMode === 'user' && {
          email: { status: StepStatus.Waiting, message: '' }
        })
      }
    } else {
      stepsInit = {
        pdb2crd: { status: StepStatus.Waiting, message: '' },
        minimize: { status: StepStatus.Waiting, message: '' },
        initfoxs: { status: StepStatus.Waiting, message: '' },
        heat: { status: StepStatus.Waiting, message: '' },
        md: { status: StepStatus.Waiting, message: '' },
        dcd2pdb: { status: StepStatus.Waiting, message: '' },
        pdb_remediate: { status: StepStatus.Waiting, message: '' },
        foxs: { status: StepStatus.Waiting, message: '' },
        multifoxs: { status: StepStatus.Waiting, message: '' },
        results: { status: StepStatus.Waiting, message: '' },
        ...(ctx.accessMode === 'user' && {
          email: { status: StepStatus.Waiting, message: '' }
        })
      }
    }

    // Initialize BilboMdAuto Job Data
    const jobData = {
      title: req.body.title,
      uuid: UUID,
      status: JobStatus.Submitted,
      pdb_file: pdbFileName,
      pae_file: paeFileName,
      data_file: datFileName,
      rg: autorgResults.rg,
      rg_min: autorgResults.rg_min,
      rg_max: autorgResults.rg_max,
      conformational_sampling: 3,
      time_submitted: new Date(),
      steps: stepsInit,
      md_engine,
      ...(md_engine === 'OpenMM' && {
        openmm_parameters: {
          ...buildOpenMMParameters({
            ...req.body,
            rg_min: autorgResults.rg_min,
            rg_max: autorgResults.rg_max
          }),
          ligands: ctx.ligands ?? []
        }
      }),
      ...(md_engine === 'CHARMM' && {
        charmm_parameters: buildCHARMMParameters({
          ...req.body,
          rg_min: autorgResults.rg_min,
          rg_max: autorgResults.rg_max
        })
      }),
      ...(originalJobId ? { resubmitted_from: originalJobId } : {}),
      access_mode: ctx.accessMode,
      ...(user ? { user } : {}),
      ...(ctx.accessMode === 'anonymous' && ctx.publicId
        ? { public_id: ctx.publicId }
        : {}),
      ...(ctx.accessMode === 'anonymous' && ctx.publicId
        ? { client_ip_hash: ctx.client_ip_hash }
        : {})
    }

    const newJob: IBilboMDAutoJob = new BilboMdAutoJob(jobData)

    // Save the job to the database
    await newJob.save()
    logger.info(
      `BilboMD-${bilbomdMode} Job saved to MongoDB: ${newJob._id.toString()}`
    )

    // Write Job params for use by NERSC job script.
    await writeJobParams(newJob._id.toString())

    // Create BullMQ Job object
    const jobDataForQueue = {
      type: bilbomdMode,
      title: newJob.title,
      uuid: newJob.uuid,
      jobid: newJob._id.toString(),
      md_engine
    }

    // Queue the job
    const BullId = await queueJob(jobDataForQueue)
    await announceNewJob(newJob)

    logger.info(`${bilbomdMode} Job assigned UUID: ${newJob.uuid}`)
    logger.info(`${bilbomdMode} Job assigned BullMQ ID: ${BullId}`)

    // Respond with job details
    if (ctx.accessMode === 'anonymous') {
      // Prefer an explicit public/frontend base URL, then the Origin header (e.g. http://localhost:3002),
      // and only fall back to the backend host as a last resort.
      const origin = req.get('origin')
      const baseUrl =
        process.env.PUBLIC_BASE_URL ||
        origin ||
        `${req.protocol}://${req.get('host')}`

      const resultPath = `/results/${ctx.publicId}`
      const resultUrl = `${baseUrl}${resultPath}`

      res.status(200).json({
        message: `New BilboMD Auto Job successfully created`,
        saxs_warnings: saxsData.warnings,
        jobid: newJob._id.toString(),
        uuid: newJob.uuid,
        md_engine,
        publicId: ctx.publicId,
        resultUrl,
        resultPath
      })
    } else {
      res.status(200).json({
        message: `New BilboMD Auto Job successfully created`,
        saxs_warnings: saxsData.warnings,
        jobid: newJob._id.toString(),
        uuid: newJob.uuid,
        md_engine
      })
    }
  } catch (error) {
    // The SAXS data have no usable Guinier region (or could not be read)
    const autoRgFailure = autoRgErrorResponse(error, AUTORG_HINTS.automatic)
    if (autoRgFailure) {
      res.status(autoRgFailure.status).json(autoRgFailure.body)
      return
    }
    const msg =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'Unknown error occurred'

    logger.error('handleBilboMDAutoJob error:', error)
    res.status(500).json({ message: msg })
  }
}

export { handleBilboMDAutoJob }
