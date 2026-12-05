// Bug reports and suggestions that signed-in users send from the header.

export const USER_REPORT_KINDS = ['bug', 'suggestion'] as const
export type UserReportKind = (typeof USER_REPORT_KINDS)[number]

export const USER_REPORT_STATUSES = ['open', 'closed'] as const
export type UserReportStatus = (typeof USER_REPORT_STATUSES)[number]

// The API refuses anything longer, and the UI enforces the same limits
export const USER_REPORT_LIMITS = {
  body: 2000,
  url: 2048,
  userAgent: 1024,
  entries: 20,
  message: 2000,
  stack: 4000,
  staffNote: 2000
} as const

export interface ClientDetails {
  browser: string | null
  browser_version: string | null
  os: string | null
  mobile: boolean
  languages: string[]
  timezone: string | null
  screen: { width: number; height: number }
  viewport: { width: number; height: number }
  device_pixel_ratio: number
  color_scheme: string | null
  theme_setting: string | null
}

/** A request that got an error back, or no answer at all (`status` null). */
export interface FailedRequest {
  at: string
  method: string
  path: string
  status: number | string | null
}

export interface PageError {
  at: string
  message: string
  source: string | null
  stack: string | null
}

export interface UserReportDiagnostics {
  client: ClientDetails
  failed_requests: FailedRequest[]
  js_errors: PageError[]
}

/** What the browser sends. Who sent it comes from the session, never the form. */
export interface UserReportCreate {
  kind: UserReportKind
  body: string
  page_url: string
  /** Bug reports only */
  diagnostics?: UserReportDiagnostics
}

export interface UserReportUpdate {
  status?: UserReportStatus
  staff_note?: string
}

export interface UserReportDTO {
  id: string
  kind: UserReportKind
  status: UserReportStatus
  user: { username: string; email: string }
  body: string
  page_url: string
  user_agent: string | null
  diagnostics: UserReportDiagnostics | null
  staff_note: string
  closed_at: string | null
  closed_by: string | null
  createdAt: string
  updatedAt: string
}

export const USER_REPORT_PAGE_SIZE = 25
export const USER_REPORT_MAX_PAGE_SIZE = 100

/** One page of reports, newest first. `page` counts from 1. */
export interface UserReportPage {
  reports: UserReportDTO[]
  total: number
  page: number
  pageSize: number
}

export interface UserReportSubmitted {
  message: string
}
