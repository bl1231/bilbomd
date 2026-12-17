import axios, { type AxiosRequestConfig } from 'axios'
import { NERSC_RETRY } from '../../config/constants.js'

const connectionErrors = new Set(['EAI_AGAIN', 'ECONNREFUSED', 'EHOSTUNREACH'])
const readErrors = new Set(['ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'ERR_NETWORK'])

const shouldRetry = (method: 'GET' | 'POST', error: unknown): boolean => {
  if (!axios.isAxiosError(error)) return false
  if (error.response) {
    const { status } = error.response
    return (
      method === 'GET' && (status === 429 || (status >= 500 && status < 600))
    )
  }
  // A dropped response can mean Slurm already accepted the job. Only repeat
  // a POST when the connection failed before sending the request.
  const code = error.code ?? ''
  return (
    connectionErrors.has(code) || (method === 'GET' && readErrors.has(code))
  )
}

const retryAfterMs = (error: unknown): number => {
  if (!axios.isAxiosError(error)) return 0
  const value = error.response?.headers['retry-after']
  if (!value) return 0
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return seconds * 1000
  return Date.parse(value) - Date.now() || 0
}

const withRetry = async <T>(
  method: 'GET' | 'POST',
  request: () => Promise<T>
): Promise<T> => {
  for (let retry = 0; ; retry++) {
    try {
      return await request()
    } catch (error) {
      if (retry >= NERSC_RETRY.MAX_RETRIES || !shouldRetry(method, error)) {
        throw error
      }
      const backoff = NERSC_RETRY.INITIAL_DELAY_MS * 2 ** retry
      const delay =
        Math.max(backoff, retryAfterMs(error)) * (1 + Math.random() * 0.2)
      // Node treats an overflowing timer as a 1 ms delay.
      if (delay > 2_147_483_647) throw error
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
}

export const nerscHttp = {
  get: (url: string, config: AxiosRequestConfig) =>
    withRetry('GET', () => axios.get(url, config)),
  post: (
    url: string,
    data: string | URLSearchParams,
    config: AxiosRequestConfig
  ) => withRetry('POST', () => axios.post(url, data, config))
}
