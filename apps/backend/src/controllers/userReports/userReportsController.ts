import { Request, Response } from 'express'
import { isValidObjectId } from 'mongoose'
import { ValidationError } from 'yup'
import { User, UserReport, IUserReport } from '@bilbomd/mongodb-schema'
import {
  USER_REPORT_KINDS,
  USER_REPORT_LIMITS,
  USER_REPORT_MAX_PAGE_SIZE,
  USER_REPORT_PAGE_SIZE,
  USER_REPORT_STATUSES,
  type UserReportCreate,
  type UserReportDiagnostics,
  type UserReportDTO,
  type UserReportPage,
  type UserReportUpdate
} from '@bilbomd/bilbomd-types'
import { logger } from '../../middleware/loggers.js'
import { sendUserReportEmail } from '../../config/nodemailerConfig.js'
import { getEnvVar } from '../../config/config.js'
import { staffRecipients } from './staffRecipients.js'
import {
  userReportCreateSchema,
  userReportUpdateSchema
} from './userReportSchema.js'

type UserReportDocument = IUserReport & { _id: { toString(): string } }

const SENT_MESSAGE: Record<UserReportCreate['kind'], string> = {
  bug: 'Thanks! The BilboMD team has your report and may reply by email.',
  suggestion:
    'Thanks! The BilboMD team has your suggestion and may reply by email.'
}

const toDTO = (report: UserReportDocument): UserReportDTO => ({
  id: report._id.toString(),
  kind: report.kind,
  status: report.status,
  user: { username: report.user.username, email: report.user.email },
  body: report.body,
  page_url: report.page_url,
  user_agent: report.user_agent ?? null,
  diagnostics:
    (report.diagnostics as UserReportDiagnostics | undefined) ?? null,
  staff_note: report.staff_note ?? '',
  closed_at: report.closed_at?.toISOString() ?? null,
  closed_by: report.closed_by ?? null,
  createdAt: report.createdAt?.toISOString() ?? '',
  updatedAt: report.updatedAt?.toISOString() ?? ''
})

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? '' : 's'}`

/** One line for the staff email; the admin panel has the rest. */
const summarizeDiagnostics = (diagnostics?: UserReportDiagnostics): string => {
  if (!diagnostics) return 'Not collected for suggestions'
  const { client, failed_requests, js_errors } = diagnostics
  const browser =
    [client.browser, client.browser_version].filter(Boolean).join(' ') ||
    'Unknown browser'
  return [
    `${browser} on ${client.os ?? 'unknown OS'}`,
    plural(failed_requests.length, 'failed request'),
    plural(js_errors.length, 'page error')
  ].join(' · ')
}

const validationMessage = (err: unknown) =>
  err instanceof ValidationError ? err.errors.join('; ') : 'Invalid request'

/** Any signed-in user. Who sent it comes from the session, never the form. */
const submitUserReport = async (req: Request, res: Response): Promise<void> => {
  let payload: UserReportCreate
  try {
    payload = (await userReportCreateSchema.validate(req.body, {
      abortEarly: false,
      stripUnknown: false
    })) as UserReportCreate
  } catch (err) {
    res.status(400).json({ message: validationMessage(err) })
    return
  }

  let sender: { username: string; email: string }
  try {
    const user = await User.findOne({ username: req.user })
      .select('_id username email')
      .lean()
    if (!user) {
      res.status(404).json({ message: 'User not found' })
      return
    }

    const userAgent = (req.headers['user-agent'] ?? '').slice(
      0,
      USER_REPORT_LIMITS.userAgent
    )
    await UserReport.create({
      kind: payload.kind,
      user: { _id: user._id, username: user.username, email: user.email },
      body: payload.body,
      page_url: payload.page_url,
      user_agent: userAgent || undefined,
      diagnostics:
        payload.kind === 'bug'
          ? (payload.diagnostics as unknown as Record<string, unknown>)
          : undefined
    })
    logger.info(`User ${user.username} sent a ${payload.kind} report`)
    sender = { username: user.username, email: user.email }
  } catch (err) {
    logger.error(`Error saving user report: ${err}`)
    res.status(500).json({ message: 'Internal server error' })
    return
  }

  // The report is saved, so acknowledge it whatever happens to the email:
  // a 500 here would invite the user to send it again
  res.status(201).json({ message: SENT_MESSAGE[payload.kind] })
  void notifyStaff(payload, sender)
}

const notifyStaff = async (
  payload: UserReportCreate,
  user: { username: string; email: string }
): Promise<void> => {
  try {
    sendUserReportEmail({
      recipients: await staffRecipients(),
      kind: payload.kind,
      username: user.username,
      email: user.email,
      body: payload.body,
      pageUrl: payload.page_url,
      diagnostics: summarizeDiagnostics(payload.diagnostics),
      url: getEnvVar('BILBOMD_URL')
    })
  } catch (err) {
    logger.error(
      `Saved a ${payload.kind} report from ${user.username} but could not email staff: ${err}`
    )
  }
}

const positiveInt = (value: unknown, fallback: number): number | null => {
  if (value === undefined) return fallback
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 ? n : null
}

/** Admins: newest first, a page at a time, optionally one kind and/or status. */
const listUserReports = async (req: Request, res: Response): Promise<void> => {
  const { kind, status } = req.query
  const page = positiveInt(req.query.page, 1)
  const pageSize = positiveInt(req.query.pageSize, USER_REPORT_PAGE_SIZE)
  if (
    page === null ||
    pageSize === null ||
    pageSize > USER_REPORT_MAX_PAGE_SIZE
  ) {
    res.status(400).json({
      message: `page must be 1 or more, and pageSize 1 to ${USER_REPORT_MAX_PAGE_SIZE}`
    })
    return
  }
  const filter: Partial<Pick<IUserReport, 'kind' | 'status'>> = {}
  if (kind !== undefined) {
    if (!USER_REPORT_KINDS.includes(kind as IUserReport['kind'])) {
      res.status(400).json({ message: 'Unknown kind' })
      return
    }
    filter.kind = kind as IUserReport['kind']
  }
  if (status !== undefined) {
    if (!USER_REPORT_STATUSES.includes(status as IUserReport['status'])) {
      res.status(400).json({ message: 'Unknown status' })
      return
    }
    filter.status = status as IUserReport['status']
  }

  try {
    const [reports, total] = await Promise.all([
      UserReport.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean<UserReportDocument[]>(),
      UserReport.countDocuments(filter)
    ])
    const body: UserReportPage = {
      reports: reports.map(toDTO),
      total,
      page,
      pageSize
    }
    res.status(200).json(body)
  } catch (err) {
    logger.error(`Error listing user reports: ${err}`)
    res.status(500).json({ message: 'Internal server error' })
  }
}

/** Admins: close or reopen a report, or keep a note on it. */
const updateUserReport = async (req: Request, res: Response): Promise<void> => {
  const id = req.params.id as string
  if (!isValidObjectId(id)) {
    res.status(400).json({ message: 'Invalid report id' })
    return
  }
  let update: UserReportUpdate
  try {
    update = (await userReportUpdateSchema.validate(req.body ?? {}, {
      abortEarly: false
    })) as UserReportUpdate
  } catch (err) {
    res.status(400).json({ message: validationMessage(err) })
    return
  }

  const set: Record<string, unknown> = {}
  const unset: Record<string, ''> = {}
  if (update.staff_note !== undefined) set.staff_note = update.staff_note
  if (update.status === 'closed') {
    set.status = 'closed'
    set.closed_at = new Date()
    set.closed_by = req.user
  } else if (update.status === 'open') {
    set.status = 'open'
    unset.closed_at = ''
    unset.closed_by = ''
  }

  try {
    const report = await UserReport.findByIdAndUpdate(
      id,
      { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
      { new: true }
    ).lean<UserReportDocument>()
    if (!report) {
      res.status(404).json({ message: 'Report not found' })
      return
    }
    logger.info(`${req.user} updated user report ${id}`)
    res.status(200).json(toDTO(report))
  } catch (err) {
    logger.error(`Error updating user report: ${err}`)
    res.status(500).json({ message: 'Internal server error' })
  }
}

export { submitUserReport, listUserReports, updateUserReport, toDTO }
