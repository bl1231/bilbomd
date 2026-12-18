import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const { spawnMock } = vi.hoisted(() => ({ spawnMock: vi.fn() }))

vi.mock('child_process', () => ({ spawn: spawnMock }))
vi.mock('../../../../config/config.js', () => ({
  getEnvVar: () => '/tmp/bilbomd-test-data'
}))
vi.mock('../../../../middleware/loggers.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }
}))
vi.mock('../../../../middleware/upload.js', () => ({
  createUpload: vi.fn(),
  getUploadErrorResponse: vi.fn()
}))
vi.mock('../saxsData.js', () => ({ prepareSaxsDataFile: vi.fn() }))

import { spawnAutoRgCalculator } from '../autoRg.js'
import { AutoRgError } from '../autoRgErrors.js'

// Stand-in for autorg.py: writes `output` to the file named by its last
// argument, then exits with `code`
const fakeAutoRg = (code: number, output?: object) => {
  spawnMock.mockImplementation((_cmd: string, args: string[]) => {
    const child = Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(),
      stderr: new EventEmitter()
    })
    const outputFile = args.at(-1)!
    setImmediate(() => {
      if (output) fs.writeFileSync(outputFile, JSON.stringify(output))
      child.emit('exit', code)
    })
    return child
  })
}

const outputFileOfLastRun = () =>
  (spawnMock.mock.calls.at(-1)![1] as string[]).at(-1)!

let jobDir: string

beforeEach(() => {
  vi.clearAllMocks()
  jobDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autorg-spawn-'))
})

afterEach(() => {
  fs.rmSync(jobDir, { recursive: true, force: true })
})

describe('spawnAutoRgCalculator', () => {
  it('resolves with the results and removes the temp file', async () => {
    fakeAutoRg(0, { rg: 30, rg_min: 28, rg_max: 45, qmin: 0.01, qmax: 0.04 })

    await expect(
      spawnAutoRgCalculator(jobDir, 'expdata.dat')
    ).resolves.toMatchObject({
      rg: 30,
      rg_min: 28,
      rg_max: 45
    })
    expect(fs.existsSync(outputFileOfLastRun())).toBe(false)
  })

  it('rejects with an AutoRgError when the data have no Guinier region', async () => {
    fakeAutoRg(2, {
      error: 'no_guinier_region',
      message: 'No acceptable Guinier region was found in the SAXS data.'
    })

    const error = await spawnAutoRgCalculator(jobDir, 'expdata.dat').catch(
      (e: unknown) => e
    )
    expect(error).toBeInstanceOf(AutoRgError)
    expect(error).toMatchObject({
      reason: 'no_guinier_region',
      message: 'No acceptable Guinier region was found in the SAXS data.'
    })
    expect(fs.existsSync(outputFileOfLastRun())).toBe(false)
  })

  it('rejects with a plain error when autorg.py fails without saying why', async () => {
    fakeAutoRg(1)

    const error = await spawnAutoRgCalculator(jobDir, 'expdata.dat').catch(
      (e: unknown) => e
    )
    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(AutoRgError)
    expect((error as Error).message).toMatch(/AutoRg exited with code 1/)
  })

  it('rejects when autorg.py exits 0 without writing results', async () => {
    fakeAutoRg(0)

    await expect(spawnAutoRgCalculator(jobDir, 'expdata.dat')).rejects.toThrow(
      'Failed to parse autoRg output: no output file was written'
    )
  })
})
