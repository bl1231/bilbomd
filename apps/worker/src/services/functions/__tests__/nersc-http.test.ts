import axios, { AxiosError, AxiosHeaders } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NERSC_RETRY } from '../../../config/constants.js'
import { nerscHttp } from '../nersc-http.js'

const ok = {
  status: 200,
  statusText: 'OK',
  headers: {},
  config: { headers: new AxiosHeaders() },
  data: { id: 'task' }
}

const httpError = (status: number, retryAfter?: string) =>
  new AxiosError('request failed', undefined, undefined, undefined, {
    ...ok,
    status,
    headers: { 'retry-after': retryAfter }
  })

describe('NERSC HTTP retries', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('backs off exponentially for transient GET failures', async () => {
    const get = vi
      .spyOn(axios, 'get')
      .mockRejectedValueOnce(new AxiosError('reset', 'ECONNRESET'))
      .mockRejectedValueOnce(httpError(503))
      .mockResolvedValue(ok)
    const result = nerscHttp.get('/tasks/1', {})
    await vi.advanceTimersByTimeAsync(199)
    expect(get).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(400)
    expect(get).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(await result).toBe(ok)
    expect(get).toHaveBeenCalledTimes(3)
  })

  it.each(['3', 'Thu, 01 Jan 1970 00:00:03 GMT'])(
    'honors Retry-After %s',
    async (header) => {
      vi.setSystemTime(0)
      const get = vi
        .spyOn(axios, 'get')
        .mockRejectedValueOnce(httpError(429, header))
        .mockResolvedValue(ok)
      const result = nerscHttp.get('/tasks/1', {})
      await vi.advanceTimersByTimeAsync(2999)
      expect(get).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(await result).toBe(ok)
    }
  )

  it('returns the last error after the configured retries', async () => {
    const error = httpError(500)
    const get = vi.spyOn(axios, 'get').mockRejectedValue(error)
    const check = expect(nerscHttp.get('/tasks/1', {})).rejects.toBe(error)
    await vi.runAllTimersAsync()
    await check
    expect(get).toHaveBeenCalledTimes(1 + NERSC_RETRY.MAX_RETRIES)
  })

  it.each([
    httpError(403),
    httpError(404),
    new AxiosError('cancelled', 'ERR_CANCELED'),
    new Error('unexpected')
  ])('passes permanent GET failures to the caller', async (error) => {
    const get = vi.spyOn(axios, 'get').mockRejectedValue(error)
    await expect(nerscHttp.get('/tasks/1', {})).rejects.toBe(error)
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('can retry a POST when no connection was made', async () => {
    const post = vi
      .spyOn(axios, 'post')
      .mockRejectedValueOnce(
        new AxiosError('connection refused', 'ECONNREFUSED')
      )
      .mockResolvedValue(ok)
    const result = nerscHttp.post('/jobs', 'job=1', {})
    await vi.runAllTimersAsync()
    expect(await result).toBe(ok)
    expect(post).toHaveBeenCalledTimes(2)
    expect(post).toHaveBeenLastCalledWith('/jobs', 'job=1', {})
  })

  it.each([
    new AxiosError('reset', 'ECONNRESET'),
    new AxiosError('timeout', 'ETIMEDOUT'),
    httpError(503),
    httpError(429)
  ])('does not resubmit a POST after possible acceptance', async (error) => {
    const post = vi.spyOn(axios, 'post').mockRejectedValue(error)
    await expect(nerscHttp.post('/jobs', 'job=1', {})).rejects.toBe(error)
    expect(post).toHaveBeenCalledTimes(1)
  })
})
