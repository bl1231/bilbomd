import { Types } from 'mongoose'

export type UserReportKindType = 'bug' | 'suggestion'
export type UserReportStatusType = 'open' | 'closed'

/** A bug report or suggestion a signed-in user sent from the header. */
export interface IUserReport {
  kind: UserReportKindType
  status: UserReportStatusType
  user: {
    _id: Types.ObjectId
    username: string
    email: string
  }
  body: string
  page_url: string
  user_agent?: string
  /** Browser details, failed requests and page errors; bug reports only */
  diagnostics?: Record<string, unknown>
  staff_note?: string
  closed_at?: Date
  closed_by?: string
  createdAt?: Date
  updatedAt?: Date
}
