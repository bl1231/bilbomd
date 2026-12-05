import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Request, Response } from 'express'
import type { UserReportDiagnostics } from '@bilbomd/bilbomd-types'

vi.mock('@bilbomd/mongodb-schema', () => ({
  User: { findOne: vi.fn() },
  UserReport: { create: vi.fn(), find: vi.fn(), findByIdAndUpdate: vi.fn() }
}))
vi.mock('../../../middleware/loggers.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}))
vi.mock('../../../config/nodemailerConfig.js', () => ({
  sendUserReportEmail: vi.fn()
}))
vi.mock('../../../config/config.js', () => ({
  getEnvVar: () => 'https://bilbomd.example'
}))
vi.mock('../staffRecipients.js', () => ({
  staffRecipients: vi.fn().mockResolvedValue(['staff@example.com'])
}))

import { User, UserReport } from '@bilbomd/mongodb-schema'
import { sendUserReportEmail } from '../../../config/nodemailerConfig.js'
import {
  listUserReports,
  submitUserReport,
  updateUserReport
} from '../userReportsController.js'

const diagnostics: UserReportDiagnostics = {
  client: {
    browser: 'Firefox',
    browser_version: '140',
    os: 'macOS',
    mobile: false,
    languages: ['en-US'],
    timezone: 'America/Los_Angeles',
    screen: { width: 1920, height: 1080 },
    viewport: { width: 1400, height: 900 },
    device_pixel_ratio: 2,
    color_scheme: 'dark',
    theme_setting: 'system'
  },
  failed_requests: [
    {
      at: '2026-12-04T00:00:00Z',
      method: 'GET',
      path: '/api/v1/jobs',
      status: 500
    }
  ],
  js_errors: []
}

const makeReq = (overrides: Partial<Request> = {}): Request =>
  ({
    user: 'alice',
    body: {},
    query: {},
    params: {},
    headers: { 'user-agent': 'Mozilla/5.0' },
    ...overrides
  }) as unknown as Request
const makeRes = (): Response => {
  const res = {} as Response
  res.status = vi.fn().mockReturnValue(res)
  res.json = vi.fn().mockReturnValue(res)
  return res
}

const alice = { _id: 'u1', username: 'alice', email: 'alice@example.com' }
const findUserReturning = (user: unknown) =>
  vi.mocked(User.findOne).mockReturnValue({
    select: () => ({ lean: () => Promise.resolve(user) })
  } as never)

const storedReport = {
  _id: { toString: () => '64b000000000000000000001' },
  kind: 'bug',
  status: 'open',
  user: alice,
  body: 'It broke',
  page_url: 'https://bilbomd.example/dashboard',
  user_agent: 'Mozilla/5.0',
  diagnostics,
  staff_note: '',
  createdAt: new Date('2026-12-04T00:00:00Z'),
  updatedAt: new Date('2026-12-04T00:00:00Z')
}

beforeEach(() => vi.clearAllMocks())

describe('submitUserReport', () => {
  it('saves a bug report with its diagnostics and emails staff', async () => {
    findUserReturning(alice)
    const res = makeRes()

    await submitUserReport(
      makeReq({
        body: {
          kind: 'bug',
          body: '  It broke  ',
          page_url: 'https://bilbomd.example/dashboard',
          diagnostics
        }
      }),
      res
    )

    expect(res.status).toHaveBeenCalledWith(201)
    expect(UserReport.create).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'bug',
        body: 'It broke',
        user: alice,
        user_agent: 'Mozilla/5.0',
        diagnostics
      })
    )
    expect(sendUserReportEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        recipients: ['staff@example.com'],
        kind: 'bug',
        email: 'alice@example.com',
        diagnostics: 'Firefox 140 on macOS · 1 failed request · 0 page errors'
      })
    )
  })

  it('takes the sender from the session, not the form', async () => {
    findUserReturning(alice)
    const res = makeRes()

    await submitUserReport(
      makeReq({
        body: {
          kind: 'suggestion',
          body: 'Idea',
          page_url: '/x',
          user: { username: 'mallory' }
        }
      }),
      res
    )

    expect(res.status).toHaveBeenCalledWith(400)
    expect(UserReport.create).not.toHaveBeenCalled()
  })

  it('drops diagnostics from a suggestion', async () => {
    findUserReturning(alice)
    const res = makeRes()

    await submitUserReport(
      makeReq({
        body: { kind: 'suggestion', body: 'Idea', page_url: '/x', diagnostics }
      }),
      res
    )

    expect(res.status).toHaveBeenCalledWith(201)
    expect(vi.mocked(UserReport.create).mock.calls[0][0]).toMatchObject({
      kind: 'suggestion',
      diagnostics: undefined
    })
  })

  it.each([
    [{ kind: 'bug', body: 'x', page_url: '/x' }, 'bug without diagnostics'],
    [{ kind: 'praise', body: 'x', page_url: '/x' }, 'unknown kind'],
    [{ kind: 'suggestion', body: '   ', page_url: '/x' }, 'blank body'],
    [
      { kind: 'suggestion', body: 'x'.repeat(2001), page_url: '/x' },
      'body too long'
    ]
  ])('refuses a %s (%s)', async (body) => {
    const res = makeRes()

    await submitUserReport(makeReq({ body }), res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(UserReport.create).not.toHaveBeenCalled()
  })

  it('returns 404 when the user is gone', async () => {
    findUserReturning(null)
    const res = makeRes()

    await submitUserReport(
      makeReq({ body: { kind: 'suggestion', body: 'Idea', page_url: '/x' } }),
      res
    )

    expect(res.status).toHaveBeenCalledWith(404)
  })
})

describe('listUserReports', () => {
  const findReturning = (reports: unknown[]) => {
    const chain = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue(reports)
    }
    vi.mocked(UserReport.find).mockReturnValue(chain as never)
    return chain
  }

  it('filters by kind and status and returns DTOs', async () => {
    findReturning([storedReport])
    const res = makeRes()

    await listUserReports(
      makeReq({ query: { kind: 'bug', status: 'open' } }),
      res
    )

    expect(UserReport.find).toHaveBeenCalledWith({
      kind: 'bug',
      status: 'open'
    })
    expect(res.json).toHaveBeenCalledWith([
      expect.objectContaining({
        id: '64b000000000000000000001',
        user: { username: 'alice', email: 'alice@example.com' },
        createdAt: '2026-12-04T00:00:00.000Z',
        closed_at: null
      })
    ])
  })

  it('refuses an unknown status', async () => {
    const res = makeRes()

    await listUserReports(makeReq({ query: { status: 'maybe' } }), res)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(UserReport.find).not.toHaveBeenCalled()
  })
})

describe('updateUserReport', () => {
  const id = '64b000000000000000000001'
  const updateReturning = (report: unknown) =>
    vi.mocked(UserReport.findByIdAndUpdate).mockReturnValue({
      lean: () => Promise.resolve(report)
    } as never)

  it('records who closed a report and when', async () => {
    updateReturning({ ...storedReport, status: 'closed' })
    const res = makeRes()

    await updateUserReport(
      makeReq({ params: { id }, body: { status: 'closed' } }),
      res
    )

    const [, update] = vi.mocked(UserReport.findByIdAndUpdate).mock.calls[0]
    expect(update).toMatchObject({
      $set: { status: 'closed', closed_by: 'alice' }
    })
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('clears the closer when reopening', async () => {
    updateReturning(storedReport)
    const res = makeRes()

    await updateUserReport(
      makeReq({ params: { id }, body: { status: 'open' } }),
      res
    )

    const [, update] = vi.mocked(UserReport.findByIdAndUpdate).mock.calls[0]
    expect(update).toEqual({
      $set: { status: 'open' },
      $unset: { closed_at: '', closed_by: '' }
    })
  })

  it('refuses an empty update', async () => {
    const res = makeRes()

    await updateUserReport(makeReq({ params: { id }, body: {} }), res)

    expect(res.status).toHaveBeenCalledWith(400)
  })

  it('refuses a bad id', async () => {
    const res = makeRes()

    await updateUserReport(
      makeReq({ params: { id: 'nope' }, body: { status: 'closed' } }),
      res
    )

    expect(res.status).toHaveBeenCalledWith(400)
  })

  it('returns 404 for a missing report', async () => {
    updateReturning(null)
    const res = makeRes()

    await updateUserReport(
      makeReq({ params: { id }, body: { staff_note: 'hi' } }),
      res
    )

    expect(res.status).toHaveBeenCalledWith(404)
  })
})
