import path from 'path'
import { logger } from '../../middleware/loggers.js'
import {
  BilboMdAlphaFoldJob,
  IBilboMDAlphaFoldJob,
  IAlphaFoldEntity,
  IBilboMDSteps,
  StepStatus,
  IUser
} from '@bilbomd/mongodb-schema'
import { alphafoldJobSchema } from '../../validation/index.js'
import { ValidationError } from 'yup'
import { Request, Response } from 'express'
import { writeJobParams, spawnAutoRgCalculator } from './index.js'
import { queueJob } from '../../queues/bilbomd.js'
import { createFastaFile } from './utils/createFastaFile.js'
import { parseAlphaFoldEntities } from './utils/parseAlphaFoldEntities.js'
import { buildOpenMMParameters } from './utils/openmmParams.js'
import { config } from '../../config/config.js'
import { buildCHARMMParameters } from './utils/charmmParams.js'
import { announceNewJob } from '../../services/announceNewJob.js'
import { serverFile } from './utils/serverFiles.js'
import { prepareSaxsDataFile, saxsDataError } from './utils/saxsData.js'
import { parseMdEngine } from './utils/mdEngine.js'
import { executionBackend } from './utils/bioemuAvailability.js'
import { AUTORG_HINTS, autoRgErrorResponse } from './utils/autoRgErrors.js'

const uploadFolder = config.uploadDir

type AutoRgResults = {
  rg: number
  rg_min: number
  rg_max: number
}

const handleBilboMDAlphaFoldJob = async (
  req: Request,
  res: Response,
  user: IUser | undefined,
  UUID: string,
  ctx: {
    accessMode: 'user' | 'anonymous'
    publicId?: string
    client_ip_hash?: string
  }
): Promise<void> => {
  const jobDir = path.join(uploadFolder, UUID)

  const md_engine = parseMdEngine(req.body.md_engine)
  logger.info(`Selected md_engine: ${md_engine}`)

  // Only the NERSC worker runs CHARMM AlphaFold jobs. Reject one here rather
  // than let it wait in the queue for a worker that will refuse it.
  const backend = executionBackend()
  if (md_engine === 'CHARMM' && backend !== 'nersc') {
    res.status(400).json({
      message: `md_engine=CHARMM is not supported for AlphaFold jobs on this deployment (${backend}). Use OpenMM.`
    })
    return
  }

  const { bilbomd_mode: bilbomdMode } = req.body
  const files = req.files as { [fieldname: string]: Express.Multer.File[] }
  logger.info(`bilbomdMode: ${bilbomdMode}`)
  logger.info(`title: ${req.body.title}`)

  // Uploaded file, or one the server placed in jobDir (example data or a
  // resubmission's reused file)
  const datFile = files['dat_file']?.[0] ?? serverFile(req, jobDir, 'dat_file')

  // Convert to Å⁻¹ and trim before validation or AutoRg read the file
  const saxsData = await prepareSaxsDataFile(datFile, req.body.q_units)
  if (!saxsData.ok) {
    res.status(400).json(saxsDataError(saxsData.message))
    return
  }

  let parsedEntities: IAlphaFoldEntity[] = []

  try {
    parsedEntities = parseAlphaFoldEntities(req.body)
    logger.info(`Parsed ${parsedEntities.length} AlphaFold entities`)
  } catch (parseErr) {
    logger.error(
      'Failed to parse entities_json or reconstruct entities',
      parseErr
    )
    res
      .status(400)
      .json({ message: 'Invalid entities_json or malformed form data' })
    return
  }

  // Collect data for validation
  logger.info(`datFile = ${datFile?.originalname}, path = ${datFile?.path}`)
  const jobPayload = {
    title: req.body.title,
    bilbomd_mode: req.body.bilbomd_mode,
    email: req.body.email,
    dat_file: datFile,
    q_units: req.body.q_units,
    entities: parsedEntities
  }

  // Validate
  try {
    await alphafoldJobSchema.validate(jobPayload, { abortEarly: false })
  } catch (validationErr) {
    if (validationErr instanceof ValidationError) {
      logger.warn('AlphaFold job payload validation failed', validationErr)
      res.status(400).json({
        message: 'Validation failed',
        errors: validationErr.inner?.map((err) => ({
          path: err.path,
          message: err.message
        }))
      })
      return
    } else {
      throw validationErr
    }
  }

  // Create the FASTA file
  await createFastaFile(parsedEntities, jobDir)

  try {
    const datFileName = datFile
      ? datFile.originalname.toLowerCase()
      : 'missing.dat'

    // If the values calculated by autorg are outside of the limits set in the mongodb
    // schema then the job will not be created in mongodb and things fail in a way that
    // the user has no idea what has gone wrong.
    const { rg, rg_min, rg_max }: AutoRgResults = await spawnAutoRgCalculator(
      jobDir,
      datFileName
    )
    // Extract limits from schema
    const rgMinBound =
      BilboMdAlphaFoldJob.schema.path('rg_min')?.options.min ?? 10
    const rgMaxBound =
      BilboMdAlphaFoldJob.schema.path('rg_max')?.options.max ?? 100

    // Validate AutoRg values before creating job
    if (
      rg <= 0 ||
      rg_min < rgMinBound ||
      rg_max > rgMaxBound ||
      rg_min > rg ||
      rg > rg_max
    ) {
      logger.warn(
        `Invalid AutoRg values for job ${req.body.title || UUID}: ${JSON.stringify(
          {
            rg,
            rg_min,
            rg_max
          }
        )}`
      )
      res.status(400).json({
        message:
          'Rg values calculated from your SAXS data are outside allowed bounds',
        autorgResults: { rg, rg_min, rg_max },
        schemaLimits: {
          rg_min: rgMinBound,
          rg_max: rgMaxBound
        }
      })
      return
    }

    let stepsInit: IBilboMDSteps

    // AutoRg already ran successfully above (invalid values cause an early
    // return), so mark it Success immediately rather than leaving it Waiting.
    const autorgStep = {
      status: StepStatus.Success,
      message: `Rg: ${rg}, Rg_min: ${rg_min}, Rg_max: ${rg_max}`
    }

    if (md_engine === 'OpenMM') {
      stepsInit = {
        alphafold: { status: StepStatus.Waiting, message: '' },
        pae: { status: StepStatus.Waiting, message: '' },
        autorg: autorgStep,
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
        alphafold: { status: StepStatus.Waiting, message: '' },
        pdb2crd: { status: StepStatus.Waiting, message: '' },
        pae: { status: StepStatus.Waiting, message: '' },
        autorg: autorgStep,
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

    const jobData = {
      title: req.body.title,
      uuid: UUID,
      data_file: datFileName,
      rg,
      rg_min,
      rg_max,
      fasta_file: 'af-entities.fasta',
      alphafold_entities: parsedEntities,
      conformational_sampling: 3,
      status: 'Submitted',
      time_submitted: new Date(),
      user,
      steps: stepsInit,
      md_engine,
      ...(md_engine === 'OpenMM' && {
        openmm_parameters: buildOpenMMParameters({
          ...req.body,
          rg_min,
          rg_max
        })
      }),
      ...(md_engine === 'CHARMM' && {
        charmm_parameters: buildCHARMMParameters({
          ...req.body,
          rg_min,
          rg_max
        })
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

    const newJob: IBilboMDAlphaFoldJob = new BilboMdAlphaFoldJob(jobData)

    // Save the job to the database
    await newJob.save()
    logger.info(`${bilbomdMode} Job saved to MongoDB: ${newJob._id.toString()}`)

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
        message: `New BilboMD AF Job successfully created`,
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
        message: `New BilboMD AF Job successfully created`,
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

    logger.error('handleBilboMDAlphaFoldJob error:', error)
    res.status(500).json({ message: msg })
  }
}

export { handleBilboMDAlphaFoldJob }
