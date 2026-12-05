import { describe, it, expect } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import type { UserReportDTO } from '@bilbomd/bilbomd-types'
import { renderWithProviders } from '../../../test/test-utils'
import { server } from '../../../test/server'
import UserReportsPanel from '../UserReportsPanel'

const REPORTS_URL = 'http://localhost:3003/api/v1/user-reports'

const report: UserReportDTO = {
  id: 'r1',
  kind: 'bug',
  status: 'open',
  user: { username: 'alice', email: 'alice@example.com' },
  body: 'Upload hangs\nat 99%',
  page_url: 'http://localhost:3002/dashboard/jobs/new',
  user_agent: 'Mozilla/5.0',
  diagnostics: {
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
        at: '2026-12-04T10:00:00Z',
        method: 'POST',
        path: '/api/v1/jobs/pdb',
        status: 500
      }
    ],
    js_errors: []
  },
  staff_note: '',
  closed_at: null,
  closed_by: null,
  createdAt: '2026-12-04T10:00:00Z',
  updatedAt: '2026-12-04T10:00:00Z'
}

describe('UserReportsPanel', () => {
  it('asks for open bug reports and lists them', async () => {
    const queries: string[] = []
    server.use(
      http.get(REPORTS_URL, ({ request }) => {
        queries.push(new URL(request.url).search)
        return HttpResponse.json([report])
      })
    )
    renderWithProviders(<UserReportsPanel />)

    expect(await screen.findByText('Upload hangs')).toBeInTheDocument()
    expect(queries[0]).toContain('kind=bug')
    expect(queries[0]).toContain('status=open')
    expect(screen.getByText('/api/v1/jobs/pdb')).toBeInTheDocument()
  })

  it('closes a report', async () => {
    const user = userEvent.setup()
    let patched: unknown
    server.use(
      http.get(REPORTS_URL, () => HttpResponse.json([report])),
      http.patch(`${REPORTS_URL}/r1`, async ({ request }) => {
        patched = await request.json()
        return HttpResponse.json({ ...report, status: 'closed' })
      })
    )
    renderWithProviders(<UserReportsPanel />)

    await user.click(await screen.findByText('Upload hangs'))
    await user.click(screen.getByRole('button', { name: 'Close' }))

    await waitFor(() => expect(patched).toEqual({ status: 'closed' }))
  })

  it('says when there is nothing to see', async () => {
    server.use(http.get(REPORTS_URL, () => HttpResponse.json([])))
    renderWithProviders(<UserReportsPanel />)

    expect(await screen.findByText('No open bug reports.')).toBeInTheDocument()
  })
})
