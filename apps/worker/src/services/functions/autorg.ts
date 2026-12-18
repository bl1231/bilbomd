import os from 'os'
import path from 'path'
import fs from 'fs-extra'
import { IBilboMDAutoJob } from '@bilbomd/mongodb-schema'
import { logger } from '../../helpers/loggers.js'
import { config } from '../../config/config.js'
import { runProcess } from '../../helpers/runProcess.js'
import { getErrorMessage } from '../../helpers/errors.js'
import { updateStepStatus } from './mongo-utils.js'

// On failure autorg.py writes {"error": <reason>, "message": <text>}
const readAutoRgFailureMessage = async (
  outputFile: string
): Promise<string | undefined> => {
  try {
    const parsed: unknown = JSON.parse(
      await fs.promises.readFile(outputFile, 'utf-8')
    )
    if (parsed && typeof parsed === 'object') {
      const { message } = parsed as { message?: unknown }
      if (typeof message === 'string' && message) return message
    }
  } catch {
    // No output file, or not JSON: fall back to the process error
  }
  return undefined
}

const runAutoRg = async (DBjob: IBilboMDAutoJob): Promise<void> => {
  const outputDir = path.join(config.uploadDir, DBjob.uuid)
  const tempOutputFile = path.join(os.tmpdir(), `autoRg_${Date.now()}.json`)

  logger.info(`Starting autorg for job ${DBjob.uuid}`)
  await updateStepStatus(DBjob, 'autorg', {
    status: 'Running',
    message: 'Calculate Rg has started.'
  })

  try {
    await runProcess({
      label: 'AutoRg',
      cmd: '/opt/envs/base/bin/python',
      args: ['/app/scripts/autorg.py', DBjob.data_file, tempOutputFile],
      cwd: outputDir,
      stdoutFile: path.join(outputDir, 'autoRg.log'),
      stderrFile: path.join(outputDir, 'autoRg_error.log'),
      timeoutMs: config.processTimeouts.helperScriptMs
    })
  } catch (error) {
    // autorg.py explains data problems (e.g. no Guinier region) in its output
    const reason = await readAutoRgFailureMessage(tempOutputFile)
    await updateStepStatus(DBjob, 'autorg', {
      status: 'Error',
      message: reason ?? getErrorMessage(error)
    })
    await fs.remove(tempOutputFile)
    // runPipelineStep's handleError rewrites the step message from the thrown
    // error, so carry the reason in it
    throw reason ? new Error(reason, { cause: error }) : error
  }

  try {
    const analysisResults = JSON.parse(
      await fs.promises.readFile(tempOutputFile, 'utf-8')
    )
    DBjob.rg = analysisResults.rg
    DBjob.rg_min = analysisResults.rg_min
    DBjob.rg_max = analysisResults.rg_max
    await DBjob.save()
  } finally {
    await fs.remove(tempOutputFile)
  }

  await updateStepStatus(DBjob, 'autorg', {
    status: 'Success',
    message: 'Calculate Rg completed successfully.'
  })
  logger.info(`Completed autorg for job ${DBjob.uuid}`)
}

export { runAutoRg }
