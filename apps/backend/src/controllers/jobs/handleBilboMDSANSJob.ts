import path from 'path'
import fs from 'fs-extra'
import mongoose from 'mongoose'
import { logger } from '../../middleware/loggers.js'
import {
  BilboMdSANSJob,
  IBilboMDSANSJob,
  StepStatus,
  IOpenMMLigand,
  IBilboMDSteps
} from '@bilbomd/mongodb-schema'
import { Request, Response } from 'express'
import { ValidationError } from 'yup'
import { writeJobParams } from './utils/jobUtils.js'
import { serverFile } from './utils/serverFiles.js'
import { isResubmitRequest } from './utils/resubmission.js'
import { materializeConstraints } from './utils/constraints.js'
import { queueJob } from '../../queues/bilbomd.js'
import { DispatchUser } from '../../types/bilbomd.js'
import { config } from '../../config/config.js'
import { buildOpenMMParameters } from './utils/openmmParams.js'
import { buildCHARMMParameters } from './utils/charmmParams.js'
import { announceNewJob } from '../../services/announceNewJob.js'
import { sansJobSchema } from '../../validation/index.js'
import { parseMdEngine } from './utils/mdEngine.js'

const uploadFolder = config.uploadDir

const handleBilboMDSANSJob = async (
  req: Request,
  res: Response,
  user: DispatchUser | undefined,
  UUID: string,
  ctx: {
    ligands?: IOpenMMLigand[]
    accessMode: 'user' | 'anonymous'
    publicId?: string
    client_ip_hash?: string
  }
) => {
  const jobDir = path.join(uploadFolder, UUID)
  try {
    const md_engine = parseMdEngine(req.body.md_engine)
    logger.info(`Selected md_engine: ${md_engine}`)
    const { bilbomd_mode: bilbomdMode } = req.body
    const files = req.files as { [fieldname: string]: Express.Multer.File[] }
    logger.info(`bilbomdMode: ${bilbomdMode}`)
    logger.info(`title: ${req.body.title}`)

    const structure = files.pdb_file?.[0] ?? serverFile(req, jobDir, 'pdb_file')
    const data = files.dat_file?.[0] ?? serverFile(req, jobDir, 'dat_file')
    const pdbFile = structure?.originalname.toLowerCase() ?? ''
    const dataFile = data?.originalname.toLowerCase() ?? ''

    // Per-chain deuteration percentages from deuteration_fraction_<chainId>
    const deuterationFractions: Record<string, number> = {}
    for (const [key, value] of Object.entries(req.body)) {
      if (key.startsWith('deuteration_fraction_')) {
        const chainId = key.slice('deuteration_fraction_'.length)
        deuterationFractions[chainId] =
          typeof value === 'number' ||
          (typeof value === 'string' && value.trim() !== '')
            ? Number(value)
            : NaN
      }
    }

    // Validate before touching the uploaded files
    try {
      await sansJobSchema.validate(
        {
          title: req.body.title,
          bilbomd_mode: bilbomdMode,
          pdb_file: structure,
          dat_file: data,
          rg_min: req.body.rg_min,
          rg_max: req.body.rg_max,
          d2o_fraction: req.body.d2o_fraction,
          deuteration_fractions: deuterationFractions,
          md_engine
        },
        {
          abortEarly: false,
          context: { ligandNames: new Set(ctx.ligands?.map((l) => l.resname)) }
        }
      )
    } catch (validationErr) {
      if (validationErr instanceof ValidationError) {
        logger.warn('SANS job payload validation failed', validationErr)
        // No job record will point at these uploads, so drop them now
        await fs.remove(jobDir)
        return res.status(400).json({
          message: 'Validation failed',
          errors: validationErr.inner?.map((err) => ({
            path: err.path,
            message: err.message
          }))
        })
      }
      throw validationErr
    }

    // Validate the constraints against the structure and write the only
    // constraint file the MD engine will read
    const constraints = await materializeConstraints({
      mode: 'pdb',
      md_engine,
      jobDir,
      structureFile: path.join(jobDir, pdbFile),
      constraintsField: req.body.constraints,
      exampleConstInp: serverFile(req, jobDir, 'inp_file')
    })
    if (!constraints.ok) {
      logger.warn('SANS job constraints rejected', constraints.errors)
      await fs.remove(jobDir)
      return res
        .status(400)
        .json({ message: 'Validation failed', errors: constraints.errors })
    }

    let stepsInit: IBilboMDSteps

    if (md_engine === 'OpenMM') {
      stepsInit = {
        minimize: { status: StepStatus.Waiting, message: '' },
        heat: { status: StepStatus.Waiting, message: '' },
        md: { status: StepStatus.Waiting, message: '' },
        pepsisans: { status: StepStatus.Waiting, message: '' },
        gasans: { status: StepStatus.Waiting, message: '' },
        results: { status: StepStatus.Waiting, message: '' },
        ...(ctx.accessMode === 'user' && {
          email: { status: StepStatus.Waiting, message: '' }
        })
      }
    } else {
      stepsInit = {
        pdb2crd: { status: StepStatus.Waiting, message: '' },
        minimize: { status: StepStatus.Waiting, message: '' },
        heat: { status: StepStatus.Waiting, message: '' },
        md: { status: StepStatus.Waiting, message: '' },
        dcd2pdb: { status: StepStatus.Waiting, message: '' },
        pdb_remediate: { status: StepStatus.Waiting, message: '' },
        pepsisans: { status: StepStatus.Waiting, message: '' },
        gasans: { status: StepStatus.Waiting, message: '' },
        results: { status: StepStatus.Waiting, message: '' },
        ...(ctx.accessMode === 'user' && {
          email: { status: StepStatus.Waiting, message: '' }
        })
      }
    }

    const jobData = {
      title: req.body.title,
      uuid: UUID,
      pdb_file: pdbFile,
      deuteration_fractions: deuterationFractions,
      d2o_fraction: req.body.d2o_fraction,
      data_file: dataFile,
      const_inp_file: constraints.constFileName,
      md_constraints: constraints.md_constraints,
      conformational_sampling: 1,
      rg: req.body.rg,
      rg_min: req.body.rg_min,
      rg_max: req.body.rg_max,
      status: 'Submitted',
      time_submitted: new Date(),
      steps: stepsInit,
      md_engine,
      ...(md_engine === 'OpenMM' && {
        openmm_parameters: {
          ...buildOpenMMParameters({
            ...req.body,
            rg_min: req.body.rg_min,
            rg_max: req.body.rg_max
          }),
          ligands: ctx.ligands ?? []
        }
      }),
      ...(md_engine === 'CHARMM' && {
        charmm_parameters: buildCHARMMParameters({
          ...req.body,
          rg_min: req.body.rg_min,
          rg_max: req.body.rg_max
        })
      }),
      ...(isResubmitRequest(req) && {
        resubmitted_from: req.body.original_job_id
      }),
      access_mode: ctx.accessMode,
      ...(user ? { user } : {}),
      ...(ctx.accessMode === 'anonymous' && ctx.publicId
        ? { public_id: ctx.publicId }
        : {}),
      ...(ctx.accessMode === 'anonymous' && ctx.publicId
        ? { client_ip_hash: ctx.client_ip_hash }
        : {})
    }

    const newJob: IBilboMDSANSJob = new BilboMdSANSJob(jobData)

    // Save the job to the database
    try {
      await newJob.save()
    } catch (error) {
      if (error instanceof mongoose.Error.ValidationError) {
        logger.error(`Validation Error: ${error.message}`)
      } else if (error instanceof Error) {
        logger.error(`Error saving newJob: ${error}`)
      } else {
        logger.error(`Unknown error: ${error}`)
      }
      res
        .status(500)
        .json({ message: 'Failed to save the job to the database' })
      return
    }

    logger.info(
      `${bilbomdMode} Job saved to  MongoDB: ${newJob._id.toString()}`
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
        message: `New BilboMD SANS Job successfully created`,
        jobid: newJob._id.toString(),
        uuid: newJob.uuid,
        md_engine,
        publicId: ctx.publicId,
        resultUrl,
        resultPath
      })
    } else {
      res.status(200).json({
        message: `New BilboMD SANS Job successfully created`,
        jobid: newJob._id.toString(),
        uuid: newJob.uuid,
        md_engine
      })
    }
  } catch (error) {
    const msg =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'Unknown error occurred'

    logger.error('handleBilboMDSANSJob error:', error)
    res.status(500).json({ message: msg })
  }
}

export { handleBilboMDSANSJob }
