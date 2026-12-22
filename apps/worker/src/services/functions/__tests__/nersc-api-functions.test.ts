import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../helpers/loggers.js', () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() }
}))
vi.mock('../../../config/config.js', () => ({
  config: { nerscBaseAPI: 'https://nersc.test' }
}))
vi.mock('../nersc-api-token-functions.js', () => ({
  ensureValidToken: vi.fn().mockResolvedValue('token')
}))
vi.mock('../nersc-http.js', () => ({
  nerscHttp: { get: vi.fn(), post: vi.fn() }
}))

import { nerscHttp } from '../nersc-http.js'
import {
  monitorTaskAtNERSC,
  nerscCommandError
} from '../nersc-api-functions.js'

describe('nerscCommandError', () => {
  const task = (status: string, result: unknown) => ({
    id: '1',
    status,
    result: JSON.stringify(result)
  })

  it('is undefined for a command that succeeded', () => {
    expect(
      nerscCommandError(task('completed', { status: 'ok', output: '' }))
    ).toBeUndefined()
  })

  it('reports a command killed by the API, though its task is completed', () => {
    // As returned for a copy that ran into the 10 minute limit
    expect(
      nerscCommandError(
        task('completed', {
          status: 'error',
          exit_code: -15,
          output: '',
          error: ''
        })
      )
    ).toBe('command ended with status error, exit code -15')
  })

  it.each([
    ['a non-zero exit code', task('completed', { status: 'ok', exit_code: 1 })],
    ['a failed task', task('failed', null)],
    ['a cancelled task', task('cancelled', null)],
    ['an empty result', task('completed', null)],
    ['an unreadable result', { id: '1', status: 'completed', result: 'oops' }]
  ])('reports %s', (_, result) => {
    expect(nerscCommandError(result)).toEqual(expect.any(String))
  })
})

describe('monitorTaskAtNERSC', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each(['completed', 'failed', 'cancelled'])(
    'polls a new task until it is %s',
    async (status) => {
      const reply = (s: string) =>
        ({ data: { id: '1', status: s, result: null } }) as never
      vi.mocked(nerscHttp.get)
        .mockResolvedValueOnce(reply('new'))
        .mockResolvedValue(reply(status))

      const result = monitorTaskAtNERSC('1')
      await vi.advanceTimersByTimeAsync(10_000)

      expect((await result).status).toBe(status)
      expect(nerscHttp.get).toHaveBeenCalledTimes(2)
    }
  )
})
