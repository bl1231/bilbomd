import { describe, it, expect } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import type { UserReportDTO } from '@bilbomd/bilbomd-types'
import { renderWithProviders } from '../../../test/test-utils'
import { server } from '../../../test/server'
import { Provider } from 'react-redux'
import { setupStore } from 'app/store'
import UserReportsPanel, { ReportItem } from '../UserReportsPanel'

const REPORTS_URL = 'http://localhost:3003/api/v1/user-reports'

const pageOf = (
  reports: UserReportDTO[],
  total = reports.length,
  page = 1
) => ({
  reports,
  total,
  page,
  pageSize: 25
})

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
        return HttpResponse.json(pageOf([report]))
      })
    )
    renderWithProviders(<UserReportsPanel />)

    expect(await screen.findByText('Upload hangs')).toBeInTheDocument()
    expect(queries[0]).toContain('kind=bug')
    expect(queries[0]).toContain('status=open')
    expect(queries[0]).toContain('page=1')
    expect(screen.getByText('/api/v1/jobs/pdb')).toBeInTheDocument()
  })

  it('closes a report', async () => {
    const user = userEvent.setup()
    let patched: unknown
    server.use(
      http.get(REPORTS_URL, () => HttpResponse.json(pageOf([report]))),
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
    server.use(http.get(REPORTS_URL, () => HttpResponse.json(pageOf([]))))
    renderWithProviders(<UserReportsPanel />)

    expect(await screen.findByText('No open bug reports.')).toBeInTheDocument()
  })

  it('pages through more reports than fit on one page', async () => {
    const user = userEvent.setup()
    const pages: (string | null)[] = []
    server.use(
      http.get(REPORTS_URL, ({ request }) => {
        const page = new URL(request.url).searchParams.get('page')
        pages.push(page)
        return HttpResponse.json(
          pageOf(
            [{ ...report, id: `r${page}`, body: `Report on page ${page}` }],
            30,
            Number(page)
          )
        )
      })
    )
    renderWithProviders(<UserReportsPanel />)

    expect(await screen.findAllByText('Report on page 1')).not.toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Go to page 2' }))

    expect(await screen.findAllByText('Report on page 2')).not.toHaveLength(0)
    expect(pages).toContain('2')
  })
})

describe('ReportItem staff note', () => {
  const renderItem = (staff_note: string) => {
    const store = setupStore()
    const ui = (note: string) => (
      <Provider store={store}>
        <ReportItem report={{ ...report, staff_note: note }} />
      </Provider>
    )
    const view = render(ui(staff_note))
    return { rerender: (note: string) => view.rerender(ui(note)) }
  }

  it("takes another admin's newer note when this one is untouched", async () => {
    const user = userEvent.setup()
    const { rerender } = renderItem('old note')
    await user.click(screen.getByText('Upload hangs'))

    rerender('newer note')

    expect(screen.getByLabelText('Staff note')).toHaveValue('newer note')
  })

  it('keeps a local edit when a newer note arrives', async () => {
    const user = userEvent.setup()
    const { rerender } = renderItem('old note')
    await user.click(screen.getByText('Upload hangs'))
    await user.type(screen.getByLabelText('Staff note'), ' + mine')

    rerender('newer note')

    expect(screen.getByLabelText('Staff note')).toHaveValue('old note + mine')
  })
})
