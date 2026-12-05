import { describe, it, expect, beforeEach } from 'vitest'
import {
  clearDiagnostics,
  collectDiagnostics,
  diagnosticsSession,
  parseOs,
  parseUserAgent,
  recordFailedRequest,
  recordPageError
} from '../diagnostics'

const FIREFOX_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:140.0) Gecko/20100101 Firefox/140.0'
const CHROME_WIN =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const EDGE =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'

beforeEach(() => clearDiagnostics())

describe('parseUserAgent', () => {
  it.each([
    [FIREFOX_MAC, 'Firefox', '140'],
    [CHROME_WIN, 'Chrome', '131'],
    [EDGE, 'Edge', '131'],
    [SAFARI_IPHONE, 'Safari', '18']
  ])('reads %s', (ua, browser, version) => {
    expect(parseUserAgent(ua)).toEqual({ browser, browser_version: version })
  })

  it('gives nulls for something unknown', () => {
    expect(parseUserAgent('curl/8.0')).toEqual({
      browser: null,
      browser_version: null
    })
  })
})

describe('parseOs', () => {
  it('reads iOS before macOS', () => {
    expect(parseOs(SAFARI_IPHONE)).toBe('iOS')
    expect(parseOs(FIREFOX_MAC)).toBe('macOS')
    expect(parseOs(CHROME_WIN)).toBe('Windows')
    expect(parseOs('curl/8.0')).toBeNull()
  })
})

describe('recording', () => {
  it('keeps only the path of a failed request', () => {
    recordFailedRequest(
      'get',
      'http://localhost:3003/api/v1/jobs?search=secret#x',
      500
    )

    expect(collectDiagnostics().failed_requests).toEqual([
      expect.objectContaining({
        method: 'GET',
        path: '/api/v1/jobs',
        status: 500
      })
    ])
  })

  it('keeps the 20 most recent entries', () => {
    for (let i = 0; i < 25; i++) recordPageError(`error ${i}`)

    const { js_errors } = collectDiagnostics()
    expect(js_errors).toHaveLength(20)
    expect(js_errors[0]?.message).toBe('error 5')
  })

  it('says so when an error has no message', () => {
    recordPageError('')

    expect(collectDiagnostics().js_errors[0]?.message).toBe('(no message)')
  })

  it('ignores a request that started before the user changed', () => {
    const startedIn = diagnosticsSession()
    clearDiagnostics()

    recordFailedRequest('GET', '/api/v1/jobs', 403, startedIn)

    expect(collectDiagnostics().failed_requests).toEqual([])
  })

  it('forgets everything on clear', () => {
    recordFailedRequest('GET', '/x', null)
    recordPageError('boom')

    clearDiagnostics()

    const { failed_requests, js_errors } = collectDiagnostics()
    expect(failed_requests).toEqual([])
    expect(js_errors).toEqual([])
  })
})

describe('collectDiagnostics', () => {
  it('snapshots the browser, so later errors are not added', () => {
    const snapshot = collectDiagnostics('dark')
    recordPageError('later')

    expect(snapshot.js_errors).toEqual([])
    expect(snapshot.client.color_scheme).toBe('dark')
    expect(snapshot.client.viewport.width).toBe(window.innerWidth)
  })
})
