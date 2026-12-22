import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { IJob } from '@bilbomd/mongodb-schema'

const { updateStepStatusMock, makeDirMock, handleErrorMock } = vi.hoisted(
  () => ({
    updateStepStatusMock: vi.fn(),
    makeDirMock: vi.fn(),
    handleErrorMock: vi.fn()
  })
)

vi.mock('../mongo-utils.js', () => ({
  updateStepStatus: updateStepStatusMock
}))

vi.mock('../job-utils.js', () => ({
  makeDir: makeDirMock,
  handleError: handleErrorMock
}))

vi.mock('../../../helpers/loggers.js', () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() }
}))

import { copyFiles, prepareBilboMDResults } from '../prepare-results.js'

const statuses = () =>
  updateStepStatusMock.mock.calls.map(([, step, s]) => [step, s.status])

beforeEach(() => {
  vi.clearAllMocks()
  updateStepStatusMock.mockResolvedValue(undefined)
})

describe('copyFiles', () => {
  it('copies only matching result files from a path with spaces', async ({
    onTestFinished
  }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'worker results '))
    onTestFinished(() => rm(dir, { recursive: true, force: true }))
    const destination = path.join(dir, 'results')
    await writeFile(path.join(dir, 'ensembles_size1.txt'), 'one')
    await writeFile(path.join(dir, 'ensembles_size2.txt'), 'two')
    await writeFile(path.join(dir, 'ensembles_size1.log'), 'skip')

    await copyFiles({
      source: path.join(dir, 'ensembles_size*.txt'),
      destination,
      filename: 'ensembles_size*.txt',
      isCritical: true
    })

    expect((await readdir(destination)).sort()).toEqual([
      'ensembles_size1.txt',
      'ensembles_size2.txt'
    ])
    expect(
      await readFile(path.join(destination, 'ensembles_size2.txt'), 'utf8')
    ).toBe('two')
  })
})

describe('prepareBilboMDResults', () => {
  it('records an error, without throwing, for a job with no structure files', async () => {
    const job = { uuid: 'j1', data_file: 'exp.dat' } as unknown as IJob

    await expect(prepareBilboMDResults(job)).resolves.toBe(false)

    expect(statuses()).toEqual([
      ['results', 'Running'],
      ['results', 'Error']
    ])
    expect(updateStepStatusMock.mock.calls.at(-1)?.[2].message).toBe(
      'Failed to gather BilboMD results: Invalid job type'
    )
    expect(makeDirMock).not.toHaveBeenCalled()
  })

  it.each([
    'crd_file',
    'pdb_file',
    'pae_file',
    'alphafold_entities',
    'openfold_entities'
  ])('gathers results for a job with %s', async (field) => {
    // Stop prepareResults at its first failure; reaching handleError shows it ran
    handleErrorMock.mockRejectedValue(new Error('stop'))
    const job = { uuid: 'j3', [field]: 'x' } as unknown as IJob

    await prepareBilboMDResults(job)

    expect(handleErrorMock).toHaveBeenCalledWith(
      expect.any(Error),
      job,
      'results'
    )
  })

  it('records an error, without throwing, when gathering results fails', async () => {
    // prepareResults hands its failures to handleError, which rethrows
    handleErrorMock.mockRejectedValue(new Error('results step failed'))
    const job = { uuid: 'j2', pdb_file: 'model.pdb' } as unknown as IJob

    await expect(prepareBilboMDResults(job)).resolves.toBe(false)

    expect(handleErrorMock).toHaveBeenCalledWith(
      expect.any(Error),
      job,
      'results'
    )
    expect(statuses()).toEqual([
      ['results', 'Running'],
      ['results', 'Error']
    ])
    expect(updateStepStatusMock.mock.calls.at(-1)?.[2].message).toBe(
      'Failed to gather BilboMD results: results step failed'
    )
    // The UI offers no download for these jobs
    expect(job.results_ready).toBe(false)
  })
})
