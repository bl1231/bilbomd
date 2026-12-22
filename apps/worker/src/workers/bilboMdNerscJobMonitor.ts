import {
  Job as DBJob,
  IJob,
  IBilboMDSteps,
  IStepStatus,
  StepStatusEnum,
  NerscStatus,
  NerscStatusEnum,
  JobStatus,
  INerscInfo
} from '@bilbomd/mongodb-schema'
import { logger } from '../helpers/loggers.js'
import { ResultsUnavailableError } from '../helpers/errors.js'
import { config } from '../config/config.js'
import axios from 'axios'
import { nerscHttp } from '../services/functions/nersc-http.js'
import { ensureValidToken } from '../services/functions/nersc-api-token-functions.js'
import { JobStatusOutputSacct } from '../types/nersc.js'
import { getSlurmStatusFile } from '../services/functions/nersc-api-functions.js'
import {
  copyBilboMDResults,
  sendBilboMDEmail,
  updateSingleJobStep,
  type StepTiming
} from '../services/functions/job-monitor-functions.js'
import { prepareBilboMDResults } from '../services/functions/prepare-results.js'
import {
  storeNerscMdConstraints,
  storeNerscMdConstraintsMidRun
} from '../services/functions/nersc-md-constraints.js'
import { sendJobFailedEmail } from '../services/functions/job-failure.js'
import {
  recordWorkerUsageEvent,
  buildContext
} from '../services/functions/usage-events.js'
import { discriminatorToPipeline } from '@bilbomd/md-utils'
import pLimit from 'p-limit'
import moment from 'moment-timezone'
import { watchJobsForChanges } from '../helpers/jobEvents.js'

// Slurm will not change these jobs again, so there is nothing left to poll.
// Error is not here: a failed NERSC query or cleanup sets it, and the next
// pass may well succeed.
const FINISHED_JOB_STATUSES = [
  JobStatus.Completed,
  JobStatus.Failed,
  JobStatus.Cancelled
]

const fetchIncompleteJobs = async (): Promise<IJob[]> => {
  return DBJob.find({
    status: { $nin: FINISHED_JOB_STATUSES },
    cleanup_in_progress: false,
    'nersc.state': { $ne: null } // Exclude jobs where nersc.state is undefined or null
  }).exec()
}

// Recover jobs that were submitted to Slurm before the fix that persists the
// nersc sub-document was deployed. Such jobs have a successful
// nersc_submit_slurm_batch step (with the NERSC JobID in the message) but no
// nersc field in MongoDB, so the normal monitor query never finds them.
const recoverStuckNerscJobs = async (): Promise<void> => {
  const stuckJobs = await DBJob.find({
    status: { $ne: JobStatus.Completed },
    cleanup_in_progress: false,
    nersc: { $exists: false },
    'steps.nersc_submit_slurm_batch.status': 'Success'
  }).exec()

  if (stuckJobs.length === 0) return
  logger.info(
    `Recovering ${stuckJobs.length} stuck NERSC job(s) missing nersc sub-document...`
  )

  for (const job of stuckJobs) {
    const message =
      (
        job.steps as Record<
          string,
          { status: string; message: string } | undefined
        >
      )?.nersc_submit_slurm_batch?.message ?? ''
    const match = message.match(/NERSC JobID (\S+)/)
    if (!match) {
      logger.warn(
        `Job ${job.uuid}: cannot parse NERSC JobID from step message "${message}" — skipping`
      )
      continue
    }
    const jobid = match[1]
    const nersc: INerscInfo = {
      jobid,
      state: NerscStatus.PENDING,
      qos: '',
      time_submitted: new Date(),
      time_started: undefined,
      time_completed: undefined
    }
    await job.updateOne({ $set: { nersc } })
    logger.info(`Job ${job.uuid}: recovered with NERSC JobID ${jobid}`)
  }
}

const queryNERSCForJobState = async (job: IJob): Promise<INerscInfo | null> => {
  try {
    const jobid = job.nersc?.jobid
    if (!jobid) {
      logger.warn('Job has no NERSC jobid.')
      await handleStateFetchFailure(job)
      return null
    }
    const nerscState = await fetchNERSCJobState(jobid)
    if (!nerscState) {
      // A freshly submitted job can take a minute or two to show up in Slurm
      // accounting (sacct), during which the API returns an empty result. If
      // the stored state is still PENDING this is expected — report a benign
      // waiting status instead of a false error.
      if (job.nersc?.state === NerscStatus.PENDING) {
        logger.info(
          `NERSC job ${jobid} not yet in Slurm accounting (state: PENDING) — will retry on next poll.`
        )
        await updateSingleJobStep(
          job,
          'nersc_job_status',
          'Waiting',
          'Waiting for job to appear in Slurm accounting...'
        )
      } else {
        logger.warn(`Failed to fetch NERSC state for job ${jobid}.`)
        await handleStateFetchFailure(job)
      }
      return null
    }
    return nerscState
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    logger.error(`Error querying NERSC for job ${job.nersc?.jobid}: ${msg}`)
    await handleMonitoringError(job, error)
    return null
  }
}

const updateJobStateInMongoDB = async (
  job: IJob,
  nerscState: INerscInfo
): Promise<void> => {
  try {
    await updateJobNerscState(job, nerscState)
    const progress = await calculateProgress(job.steps)
    job.progress = progress
    const jobid = job.nersc?.jobid ?? 'unknown'
    const state = job.nersc?.state ?? 'unknown'
    logger.info(`Job: ${jobid} State: ${state} Progress: ${progress}%`)
    await job.save()
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    logger.error(`Error updating job ${job.nersc?.jobid} in MongoDB: ${msg}`)
    await handleMonitoringError(job, error)
  }
}

const markJobAsCompleted = async (job: IJob): Promise<void> => {
  try {
    // Skip if already Completed
    if (job.status === 'Completed') {
      return
    }

    // Skip if cleanup is already in progress
    if (job.cleanup_in_progress) {
      return
    }

    const jobid = job.nersc?.jobid ?? 'unknown'
    logger.info(`Job ${jobid} is COMPLETED. Initiating cleanup.`)
    job.cleanup_in_progress = true
    await job.save()

    await performJobCleanup(job)

    job.cleanup_in_progress = false
    await job.save()
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    logger.error(`Error during cleanup for job ${job.nersc?.jobid}: ${msg}`)

    // Make sure to reset the flag so it's not stuck forever
    job.cleanup_in_progress = false
    await job.save()
  }
}

const markJobAsFailed = async (job: IJob): Promise<void> => {
  try {
    const jobid = job.nersc?.jobid ?? 'unknown'
    logger.info(`Marking job ${jobid} as FAILED`)
    job.status = 'Failed'
    await job.save()
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    logger.error(`Error marking job ${job.nersc?.jobid} as FAILED: ${msg}`)
  }
}

const markJobAsCancelled = async (job: IJob): Promise<void> => {
  try {
    const jobid = job.nersc?.jobid ?? 'unknown'
    logger.info(`Marking job ${jobid} as CANCELLED`)
    job.status = 'Cancelled'
    await job.save()
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    logger.error(`Error marking job ${job.nersc?.jobid} as CANCELLED: ${msg}`)
  }
}

// Scripts generated before the self-scancel was removed cancel their own Slurm
// job when a step fails, so Slurm reports CANCELLED for what is a failure.
// status.txt tells the two apart: a user cancellation leaves no step in Error.
const hasFailedSlurmStep = (job: IJob): boolean =>
  Object.entries(plainSteps(job.steps)).some(
    ([name, step]) => !name.startsWith('nersc_') && step?.status === 'Error'
  )

const markJobAsPending = async (job: IJob): Promise<void> => {
  try {
    job.status = 'Pending'
    await job.save()
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    logger.error(`Error marking job ${job.nersc?.jobid} as PENDING: ${msg}`)
  }
}

const markJobAsRunning = async (job: IJob): Promise<void> => {
  try {
    job.status = 'Running'
    await job.save()
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    logger.error(`Error marking job ${job.nersc?.jobid} as RUNNING: ${msg}`)
  }
}

// Sync job.status from a known NERSC state without recording usage events.
// Used as a fallback when the NERSC API query fails but we have a stored state.
const syncJobStatusFromNerscState = async (
  job: IJob,
  state: NerscStatusEnum
): Promise<void> => {
  switch (state) {
    case 'COMPLETED':
      await markJobAsCompleted(job)
      break
    case 'FAILED':
    case 'TIMEOUT':
    case 'OUT_OF_MEMORY':
    case 'NODE_FAIL':
      await markJobAsFailed(job)
      break
    case 'CANCELLED':
    case 'PREEMPTED':
      await markJobAsCancelled(job)
      break
    case 'PENDING':
      await markJobAsPending(job)
      break
    case 'RUNNING':
      await markJobAsRunning(job)
      break
    case 'SUSPENDED':
      logger.warn(`Job ${job.uuid} is suspended (from stored state).`)
      break
    case 'UNKNOWN':
    default:
      logger.warn(
        `Job ${job.uuid} has unresolvable state: ${state}. Manual intervention may be required.`
      )
      break
  }
}

const monitorAndCleanupJobs = async (): Promise<void> => {
  let notifyChangedJobs: (() => void) | undefined
  try {
    // Recover any jobs stuck without a nersc sub-document (submitted before the
    // fix was deployed). Idempotent — once recovered they satisfy the normal
    // fetchIncompleteJobs query and are no longer returned here.
    await recoverStuckNerscJobs()

    logger.info('Starting job monitoring and cleanup...')

    // Step 1: Fetch all jobs where nersc.state is not null from MongoDB
    const jobs = await fetchIncompleteJobs()
    logger.info(`Found ${jobs.length} jobs in with non-Completed state.`)

    // The pass below updates each job through many small writes; tell the UI
    // about the jobs that changed once it's done (even if it failed partway)
    notifyChangedJobs = watchJobsForChanges(jobs)

    // Process jobs in parallel with concurrency limit of 10
    const limit = pLimit(10)

    await Promise.all(
      jobs.map((job) =>
        limit(async () => {
          const nerscState = await queryNERSCForJobState(job)
          if (!nerscState) {
            // NERSC query failed (null jobid or API error). Fall back to syncing
            // job.status from whatever nersc.state is already stored in MongoDB.
            // This ensures manual state edits and previously-stored states are
            // always reflected in job.status without requiring a live NERSC query.
            const storedState = job.nersc?.state
            if (storedState) {
              logger.info(
                `Job ${job.uuid}: NERSC query unavailable, syncing job.status from stored state: ${storedState}`
              )
              await syncJobStatusFromNerscState(job, storedState)
            }
            return
          }

          // Running jobs are fetched again on every pass; only record usage
          // events when the status changes.
          const previousStatus = job.status

          // Step 2: Update the job state in MongoDB
          await updateJobStateInMongoDB(job, nerscState)

          // Step 3: Handle the job based on its NERSC state
          const pipeline = discriminatorToPipeline(job.__t)
          const context = buildContext({ access_mode: 'user', user: job.user })
          const started =
            job.nersc?.time_started && job.nersc.time_started.getTime() > 0
              ? job.nersc.time_started
              : undefined
          const completed =
            job.nersc?.time_completed && job.nersc.time_completed.getTime() > 0
              ? job.nersc.time_completed
              : undefined
          const duration_ms =
            started && completed
              ? completed.getTime() - started.getTime()
              : undefined

          const reportFailedJob = async (reason: string) => {
            if (previousStatus === 'Failed') return
            await recordWorkerUsageEvent({
              uuid: job.uuid,
              pipeline,
              eventType: 'job_failed',
              jobId: job._id,
              context,
              nersc: {
                jobid: job.nersc?.jobid,
                qos: nerscState.qos ?? undefined
              },
              metadata: { stage: 'monitor', reason }
            })
            await markJobAsFailed(job)
            await sendJobFailedEmail(job)
          }

          switch (nerscState.state) {
            case 'COMPLETED':
              await recordWorkerUsageEvent({
                uuid: job.uuid,
                pipeline,
                eventType: 'job_completed',
                jobId: job._id,
                context,
                nersc: {
                  jobid: job.nersc?.jobid,
                  qos: nerscState.qos ?? undefined
                },
                durationMs: duration_ms,
                metadata: {
                  stage: 'monitor',
                  source: 'sacct',
                  state: nerscState.state,
                  time_submitted: job.nersc?.time_submitted,
                  time_started: job.nersc?.time_started,
                  time_completed: job.nersc?.time_completed
                }
              })
              await markJobAsCompleted(job)
              break

            case 'FAILED':
            case 'TIMEOUT':
            case 'OUT_OF_MEMORY':
            case 'NODE_FAIL':
              logger.warn(
                `Job ${job.nersc?.jobid} failed with state: ${nerscState.state}`
              )
              await reportFailedJob(nerscState.state)
              break

            case 'CANCELLED':
            case 'PREEMPTED':
              if (nerscState.state === 'CANCELLED' && hasFailedSlurmStep(job)) {
                logger.warn(
                  `Job ${job.nersc?.jobid} was cancelled by its own Slurm script after a step failed.`
                )
                await reportFailedJob('STEP_ERROR')
                break
              }
              logger.info(`Job ${job.nersc?.jobid} was cancelled or preempted.`)
              if (previousStatus === 'Cancelled') break
              await recordWorkerUsageEvent({
                uuid: job.uuid,
                pipeline,
                eventType: 'job_cancelled',
                jobId: job._id,
                context,
                nersc: {
                  jobid: job.nersc?.jobid,
                  qos: nerscState.qos ?? undefined
                },
                metadata: { stage: 'monitor' }
              })
              await markJobAsCancelled(job)
              break

            case 'PENDING':
              await markJobAsPending(job)
              break

            case 'RUNNING':
              if (previousStatus === 'Running') break
              await recordWorkerUsageEvent({
                uuid: job.uuid,
                pipeline,
                eventType: 'job_started',
                jobId: job._id,
                context,
                nersc: {
                  jobid: job.nersc?.jobid,
                  qos: nerscState.qos ?? undefined
                },
                metadata: { stage: 'monitor' }
              })
              await markJobAsRunning(job)
              break

            case 'SUSPENDED':
              logger.warn(
                `Job ${job.nersc?.jobid} is suspended. Will retry later.`
              )
              break

            case 'UNKNOWN':
            default:
              logger.error(
                `Job ${job.nersc?.jobid} is in an unexpected state: ${nerscState.state}`
              )
              break
          }
        })
      )
    )
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    logger.error(`Error during job monitoring: ${msg}`)
  } finally {
    notifyChangedJobs?.()
  }
}

const handleMonitoringError = async (
  job: IJob,
  error: unknown
): Promise<void> => {
  const msg =
    error && typeof error === 'object' && 'message' in error
      ? (error as { message: string }).message
      : String(error)
  await updateSingleJobStep(job, 'nersc_job_status', 'Error', `Error: ${msg}`)
  job.status = 'Error'
  await job.save()
}

const createDefaultNerscInfo = (): INerscInfo => {
  return {
    jobid: '',
    state: NerscStatus.UNKNOWN,
    qos: '',
    time_submitted: new Date(0),
    time_started: new Date(0),
    time_completed: new Date(0)
  }
}

// sacct reports the epoch placeholder for a time it does not have yet
const slurmJobTiming = ({
  time_started,
  time_completed
}: INerscInfo): StepTiming => {
  const started_at =
    time_started && time_started.getTime() > 0 ? time_started : undefined
  const completed_at =
    time_completed && time_completed.getTime() > 0 ? time_completed : undefined
  return {
    ...(started_at && { started_at }),
    ...(completed_at && { completed_at }),
    ...(started_at &&
      completed_at && {
        duration_ms: completed_at.getTime() - started_at.getTime()
      })
  }
}

const updateJobNerscState = async (
  job: IJob,
  nerscState: INerscInfo
): Promise<void> => {
  if (!job.nersc) {
    job.nersc = createDefaultNerscInfo()
  }
  job.nersc.state = nerscState.state
  job.nersc.qos = nerscState.qos
  job.nersc.time_started = nerscState.time_started
  job.nersc.time_completed = nerscState.time_completed

  await job.save()
  // logger.info(`Updated job ${job.nersc.jobid} with state: ${nerscState.state}`)

  // Update NERSC job status step. It is rewritten on every poll, so its
  // timing comes from Slurm accounting: how long the job itself ran.
  await updateSingleJobStep(
    job,
    'nersc_job_status',
    'Success',
    `NERSC job status: ${nerscState.state}`,
    slurmJobTiming(nerscState)
  )

  // Update the job steps from the Slurm status file.
  // status.txt is written by the Slurm job during execution and does not exist
  // while the job is PENDING in the queue — skip it in that state.
  if (nerscState.state !== NerscStatus.PENDING) {
    let statusSteps: Record<string, StepStatusEnum> | undefined
    try {
      statusSteps = await updateJobStepsFromSlurmStatusFile(job)
    } catch (error) {
      logger.warn(
        `status.txt not yet available for job ${job.uuid} (state: ${nerscState.state}): ${error}`
      )
    }
    // Once the Slurm job has written its constraint files, record them so
    // the UI shows the constraint track while MD runs, as on the beamline
    if (statusSteps && nerscState.state === NerscStatus.RUNNING) {
      await storeNerscMdConstraintsMidRun(job, statusSteps)
    }
  }
}

// Normalizes raw Slurm state to your internal enum
const normalizeState = (state: string): NerscStatusEnum => {
  return NerscStatus[state as keyof typeof NerscStatus] ?? NerscStatus.UNKNOWN
}

// Cleans and validates Slurm state string (main helper)
const cleanSlurmState = (
  rawState: string | undefined,
  jobID: string
): NerscStatusEnum => {
  if (!rawState) return NerscStatus.UNKNOWN

  const trimmed = rawState.split(' ')[0].toUpperCase()
  const normalized = normalizeState(trimmed)

  if (Object.values(NerscStatus).includes(normalized)) {
    return normalized
  } else {
    logger.warn(
      `Unknown or unexpected state "${rawState}" (normalized to "${normalized}") for NERSC job ${jobID}`
    )
    return NerscStatus.UNKNOWN
  }
}

// sacct reports times as Perlmutter's local wall-clock time with no offset
// (e.g. '2026-09-28T22:22:05'). new Date() would read that in the worker's
// own timezone (UTC in our containers), putting every time 7-8 hours early.
const SLURM_TIMEZONE = 'America/Los_Angeles'

// Parses a sacct time, or returns the epoch placeholder for a missing or
// unset one ('Unknown', 'N/A', 'None').
const parseSlurmTime = (value?: string): Date => {
  const parsed = value
    ? moment.tz(value, moment.ISO_8601, true, SLURM_TIMEZONE)
    : null
  return parsed?.isValid() ? parsed.toDate() : new Date(0)
}

const fetchNERSCJobState = async (
  jobID: string
): Promise<INerscInfo | null> => {
  // cached=false asks Slurm directly. The default (cached=true) reads the SF
  // API's own job database, which returned no output for our jobs, leaving
  // them PENDING in BilboMD long after Slurm had run them.
  const url = `${config.nerscBaseAPI}/compute/jobs/perlmutter/${jobID}?sacct=true&cached=false`
  // logger.info(`Fetching state for NERSC job: ${jobID} from URL: ${url}`)

  const token = await ensureValidToken() // Fetch or refresh the token
  const headers = {
    accept: 'application/json',
    Authorization: `Bearer ${token}`
  }

  try {
    const response = await nerscHttp.get(url, { headers })

    if (response.data.output && response.data.output.length > 0) {
      const jobDetails: JobStatusOutputSacct = response.data.output[0]

      // Log the entire jobDetails object for debugging
      // logger.info(`Job Details for ${jobID}: ${JSON.stringify(jobDetails, null, 2)}`)
      return {
        jobid: jobID,
        state: cleanSlurmState(jobDetails.state, jobID),
        qos: jobDetails.qos || null,
        time_submitted: parseSlurmTime(jobDetails.submit),
        time_started: parseSlurmTime(jobDetails.start),
        time_completed: parseSlurmTime(jobDetails.end)
      }
    } else {
      logger.warn(`No output received for NERSC job: ${jobID}`)
      return null
    }
  } catch (error: unknown) {
    if (axios.isAxiosError(error) && error.response?.status === 403) {
      logger.error(`Authorization error for job ${jobID}. Check your token.`)
      throw new Error('Authorization failed. Token might need refresh.')
    } else {
      const msg = error instanceof Error ? error.message : String(error)
      logger.error(`Error fetching state for NERSC job ${jobID}: ${msg}`)
      throw error
    }
  }
}

const handleStateFetchFailure = async (job: IJob) => {
  await updateSingleJobStep(
    job,
    'nersc_job_status',
    'Error',
    'Failed to fetch NERSC job state.'
  )
}

const performJobCleanup = async (DBjob: IJob) => {
  try {
    const jobid = DBjob.nersc?.jobid ?? 'unknown'
    logger.info(`Starting cleanup for job: ${jobid}, current state: COMPLETED`)

    // Perform cleanup tasks
    await copyBilboMDResults(DBjob)
    // The Slurm job wrote the constraints the beamline pipelines store while
    // running; read them from the copied-back files before preparing results
    await storeNerscMdConstraints(DBjob)
    if (!(await prepareBilboMDResults(DBjob))) {
      throw new ResultsUnavailableError('could not prepare the results')
    }
    await sendBilboMDEmail(DBjob, {
      message: 'Cleanup completed successfully.',
      error: false
    })

    // Update job status to 'Completed'
    DBjob.status = 'Completed'
    DBjob.progress = 100
    logger.info(`Cleanup completed successfully for job ${jobid}`)

    // Save the updated job status
    await DBjob.save()
  } catch (error: unknown) {
    const jobid = DBjob.nersc?.jobid ?? 'unknown'
    const msg = error instanceof Error ? error.message : String(error)
    logger.error(`Error during cleanup for job ${jobid}: ${msg}`)

    // Error is polled again on the next pass, which runs this cleanup again.
    // Once the results can't be delivered, stop and tell the owner instead.
    if (error instanceof ResultsUnavailableError) {
      await markJobAsFailed(DBjob)
      await sendJobFailedEmail(DBjob)
      return
    }
    DBjob.status = 'Error'
    await DBjob.save()
  }
}

// A job's steps as a plain { name: { status, message } } object. job.steps is
// a Mongoose subdocument: Object.values() and spreading it return Mongoose
// internals ($__parent, _doc, ...), not the steps.
type StepMap = Partial<Record<keyof IBilboMDSteps, IStepStatus>>

const plainSteps = (steps?: IBilboMDSteps): StepMap => {
  if (!steps) return {}
  const plain = JSON.parse(JSON.stringify(steps)) as Record<string, unknown>
  return Object.fromEntries(
    Object.entries(plain).filter(
      ([, step]) =>
        typeof step === 'object' && step !== null && 'status' in step
    )
  ) as StepMap
}

const calculateProgress = async (steps?: IBilboMDSteps): Promise<number> => {
  const stepStatuses = Object.values(plainSteps(steps))
  const totalSteps = stepStatuses.length

  if (totalSteps === 0) return 0 // Avoid division by zero

  // Count the steps marked as 'Success'
  const completedSteps = stepStatuses.filter(
    (step) => step?.status === 'Success'
  ).length

  // Calculate the percentage of completed steps
  return Math.round((completedSteps / totalSteps) * 100)
}

// A status.txt line is "<step>: <status> [<started> [<completed> [<error>]]]", with the
// times in seconds since the epoch as recorded by the Slurm script. Scripts
// generated before the times were added write only "<step>: <status>".
const parseStatusLine = (
  line: string
): { step: string; status: IStepStatus } | null => {
  const separator = line.indexOf(':')
  if (separator === -1) return null
  const step = line.slice(0, separator).trim()
  const [status, started, completed, ...detail] = line
    .slice(separator + 1)
    .trim()
    .split(/\s+/)
  const toDate = (seconds?: string) =>
    seconds && /^\d+$/.test(seconds)
      ? new Date(Number(seconds) * 1000)
      : undefined
  const started_at = toDate(started)
  const completed_at = toDate(completed)
  return {
    step,
    status: {
      status: status as StepStatusEnum,
      message: status === 'Error' && detail.length ? detail.join(' ') : status,
      ...(started_at && { started_at }),
      ...(completed_at && { completed_at }),
      ...(started_at &&
        completed_at && {
          duration_ms: completed_at.getTime() - started_at.getTime()
        })
    }
  }
}

// Returns the status of every step in status.txt, including Slurm-only steps
// (pae2constraints, consmerge, ...) that the job document does not track
const updateJobStepsFromSlurmStatusFile = async (
  DBJob: IJob
): Promise<Record<string, StepStatusEnum>> => {
  try {
    const currentSteps = plainSteps(DBJob.steps)
    const UUID = DBJob.uuid
    const contents: string = await getSlurmStatusFile(UUID)
    const lines = contents.split('\n').filter(Boolean) // Filter out empty lines

    // Update steps from the status file
    const statusSteps: Record<string, StepStatusEnum> = {}
    const updatedSteps = lines.reduce(
      (acc, line) => {
        const parsed = parseStatusLine(line)
        if (!parsed) return acc
        statusSteps[parsed.step] = parsed.status.status
        if (parsed.step in currentSteps) {
          acc[parsed.step as keyof IBilboMDSteps] = parsed.status
        }
        return acc
      },
      { ...currentSteps }
    )

    // Apply the updated steps to the job
    DBJob.steps = updatedSteps as IBilboMDSteps
    await DBJob.save()
    return statusSteps
  } catch (error) {
    logger.error(`Unable to update job status for ${DBJob._id}: ${error}`)
    throw error
  }
}

export {
  monitorAndCleanupJobs,
  queryNERSCForJobState,
  calculateProgress,
  parseSlurmTime,
  parseStatusLine
}
