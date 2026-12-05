// What a bug report tells staff about the browser and what just went wrong.
// Nothing leaves the browser until someone sends a report, and the report
// dialog shows all of it first.
import {
  USER_REPORT_LIMITS as LIMIT,
  type ClientDetails,
  type FailedRequest,
  type PageError,
  type UserReportDiagnostics
} from '@bilbomd/bilbomd-types'
import { COLOR_SCHEME_STORAGE_KEY } from 'themes/useColorTheme'

const failedRequests: FailedRequest[] = []
const pageErrors: PageError[] = []
// Goes up when the user changes, so a request sent for the last user can't
// land in the next user's report by failing late
let session = 0

/** Which session a request starts in, to pass to recordFailedRequest. */
export const diagnosticsSession = (): number => session

const keepRecent = <T>(entries: T[], entry: T) => {
  entries.push(entry)
  if (entries.length > LIMIT.entries) entries.shift()
}

/** Just the path: query strings can hold search terms and the like. */
const pathOf = (url: string): string => {
  try {
    return new URL(url, window.location.origin).pathname.slice(0, LIMIT.url)
  } catch {
    return (url.split(/[?#]/)[0] ?? '').slice(0, LIMIT.url)
  }
}

/** A request that got an error back, or no answer at all (a string status
 * such as FETCH_ERROR, or null). */
export const recordFailedRequest = (
  method: string,
  url: string,
  status: number | string | null,
  startedIn: number = session
) => {
  if (startedIn !== session) return
  keepRecent(failedRequests, {
    at: new Date().toISOString(),
    method: method.toUpperCase().slice(0, 16),
    path: pathOf(url),
    status: typeof status === 'string' ? status.slice(0, 32) : status
  })
}

export const recordPageError = (
  message: string,
  source?: string,
  stack?: string
) => {
  keepRecent(pageErrors, {
    at: new Date().toISOString(),
    // `Promise.reject(new Error())` has no message; say so rather than send ''
    message: (message || '(no message)').slice(0, LIMIT.message),
    source: source?.slice(0, LIMIT.url) ?? null,
    stack: stack?.slice(0, LIMIT.stack) ?? null
  })
}

let installed = false

/** Catches errors nothing else handled. Render crashes go through the
 * ErrorBoundary's onError. */
export const installErrorCapture = () => {
  if (installed) return
  installed = true
  window.addEventListener('error', (event) => {
    const source = event.filename
      ? `${event.filename}:${event.lineno}:${event.colno}`
      : undefined
    recordPageError(
      event.message,
      source,
      event.error instanceof Error ? event.error.stack : undefined
    )
  })
  window.addEventListener('unhandledrejection', (event) => {
    const { reason } = event
    if (reason instanceof Error)
      recordPageError(reason.message, undefined, reason.stack)
    else recordPageError(String(reason))
  })
}

/** The browser's name and major version, from its User-Agent string. */
export const parseUserAgent = (
  ua: string
): Pick<ClientDetails, 'browser' | 'browser_version'> => {
  const known: [string, RegExp][] = [
    ['Edge', /Edg(?:e|A|iOS)?\/(\d+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
    ['Safari', /Version\/(\d+).*Safari\//]
  ]
  for (const [browser, pattern] of known) {
    const match = ua.match(pattern)
    if (match) return { browser, browser_version: match[1] ?? null }
  }
  return { browser: null, browser_version: null }
}

export const parseOs = (ua: string): string | null => {
  // iOS and Android first: their User-Agents also mention Mac OS X and Linux
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS'
  if (/Android/.test(ua)) return 'Android'
  if (/Mac OS X/.test(ua)) return 'macOS'
  if (/Windows/.test(ua)) return 'Windows'
  if (/CrOS/.test(ua)) return 'ChromeOS'
  if (/Linux/.test(ua)) return 'Linux'
  return null
}

const savedTheme = (): string => {
  try {
    return localStorage.getItem(COLOR_SCHEME_STORAGE_KEY) ?? 'system'
  } catch {
    return 'system'
  }
}

/** A snapshot, so what the dialog shows is exactly what gets sent.
 * `colorScheme` is the mode in effect (light or dark). */
export const collectDiagnostics = (
  colorScheme: string | null = null
): UserReportDiagnostics => {
  const ua = navigator.userAgent
  return {
    client: {
      ...parseUserAgent(ua),
      os: parseOs(ua),
      mobile: /Mobi/.test(ua),
      languages: [...(navigator.languages ?? [])]
        .slice(0, 20)
        .map((lang) => lang.slice(0, 64)),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
      screen: { width: window.screen.width, height: window.screen.height },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      device_pixel_ratio: window.devicePixelRatio,
      color_scheme: colorScheme,
      theme_setting: savedTheme()
    },
    failed_requests: [...failedRequests],
    js_errors: [...pageErrors]
  }
}

/** Forget everything recorded: at login and logout, as one user's paths and
 * errors must not be sent in another's report. */
export const clearDiagnostics = () => {
  session += 1
  failedRequests.length = 0
  pageErrors.length = 0
}
