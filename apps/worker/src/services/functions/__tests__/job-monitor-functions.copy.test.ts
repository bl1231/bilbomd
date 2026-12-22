import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { IJob } from '@bilbomd/mongodb-schema'

vi.mock('../../../helpers/loggers.js', () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() }
}))
vi.mock('../../../config/config.js', () => ({
  config: { scripts: { copyFromScratchToCFSScript: 'copy-back-to-cfs.sh' } }
}))
vi.mock('../../../helpers/mailer.js', () => ({ sendJobCompleteEmail: vi.fn() }))
vi.mock('../nersc-api-functions.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../nersc-api-functions.js')>()),
  executeNerscScript: vi.fn().mockResolvedValue('task-1'),
  monitorTaskAtNERSC: vi.fn()
}))

import { ResultsUnavailableError } from '../../../helpers/errors.js'
import { copyBilboMDResults } from '../job-monitor-functions.js'
import {
  executeNerscScript,
  monitorTaskAtNERSC
} from '../nersc-api-functions.js'

const task = (result: object) => ({
  id: 'task-1',
  status: 'completed',
  result: JSON.stringify(result)
})
const ok = task({ status: 'ok', output: '', error: '' })
const killed = task({ status: 'error', exit_code: -15, output: '', error: '' })

const makeJob = () =>
  ({ uuid: 'u1', steps: {}, save: vi.fn() }) as unknown as IJob
const copyStatuses = (job: IJob) => [
  job.steps?.copy_results_to_cfs?.status,
  job.steps?.nersc_copy_results_to_cfs?.status
]

describe('copyBilboMDResults', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('copies once when the copy completes', async () => {
    vi.mocked(monitorTaskAtNERSC).mockResolvedValueOnce(ok)
    const job = makeJob()

    await copyBilboMDResults(job)

    expect(executeNerscScript).toHaveBeenCalledExactlyOnceWith(
      'copy-back-to-cfs.sh',
      'u1'
    )
    expect(copyStatuses(job)).toEqual(['Success', 'Success'])
  })

  it('runs the copy again after the API kills it', async () => {
    vi.mocked(monitorTaskAtNERSC)
      .mockResolvedValueOnce(killed)
      .mockResolvedValueOnce(ok)
    const job = makeJob()

    await copyBilboMDResults(job)

    expect(executeNerscScript).toHaveBeenCalledTimes(2)
    expect(copyStatuses(job)).toEqual(['Success', 'Success'])
  })

  it('gives up after three incomplete copies', async () => {
    vi.mocked(monitorTaskAtNERSC).mockResolvedValue(killed)
    const job = makeJob()

    await expect(copyBilboMDResults(job)).rejects.toThrow(
      ResultsUnavailableError
    )

    expect(executeNerscScript).toHaveBeenCalledTimes(3)
    expect(copyStatuses(job)).toEqual(['Error', 'Error'])
    expect(job.steps?.copy_results_to_cfs?.message).toContain('exit code -15')
  })

  it('passes on an API failure without calling it an incomplete copy', async () => {
    vi.mocked(executeNerscScript).mockRejectedValueOnce(new Error('ECONNRESET'))
    const job = makeJob()

    const error = await copyBilboMDResults(job).catch((e: unknown) => e)

    expect(error).toEqual(new Error('ECONNRESET'))
    expect(error).not.toBeInstanceOf(ResultsUnavailableError)
    expect(copyStatuses(job)).toEqual(['Error', 'Error'])
  })
})
