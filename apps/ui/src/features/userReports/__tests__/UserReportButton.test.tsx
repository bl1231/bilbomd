import { describe, it, expect, beforeEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import type { UserReportCreate } from '@bilbomd/bilbomd-types'
import { renderWithProviders } from '../../../test/test-utils'
import { server } from '../../../test/server'
import { clearDiagnostics, recordFailedRequest } from 'utils/diagnostics'
import { BugReportButton, SuggestionButton } from '../UserReportButton'

const REPORTS_URL = 'http://localhost:3003/api/v1/user-reports'

const captureSubmissions = () => {
  const bodies: UserReportCreate[] = []
  server.use(
    http.post(REPORTS_URL, async ({ request }) => {
      bodies.push((await request.json()) as UserReportCreate)
      return HttpResponse.json({ message: 'Thanks, got it.' }, { status: 201 })
    })
  )
  return bodies
}

beforeEach(() => clearDiagnostics())

describe('BugReportButton', () => {
  it('sends what the user wrote with the diagnostics it showed', async () => {
    const user = userEvent.setup()
    const bodies = captureSubmissions()
    recordFailedRequest('GET', '/api/v1/jobs', 500)
    renderWithProviders(<BugReportButton />)

    await user.click(screen.getByRole('button', { name: 'Report a bug' }))
    expect(
      screen.getByText('1 failed request from this visit')
    ).toBeInTheDocument()
    await user.type(screen.getByLabelText(/What went wrong/), 'Upload hangs')
    await user.click(screen.getByRole('button', { name: 'Send report' }))

    expect(await screen.findByText('Thanks, got it.')).toBeInTheDocument()
    expect(bodies).toHaveLength(1)
    expect(bodies[0]).toMatchObject({
      kind: 'bug',
      body: 'Upload hangs',
      diagnostics: {
        failed_requests: [expect.objectContaining({ path: '/api/v1/jobs' })]
      }
    })
  })

  it('will not send an empty report', async () => {
    const user = userEvent.setup()
    const bodies = captureSubmissions()
    renderWithProviders(<BugReportButton />)

    await user.click(screen.getByRole('button', { name: 'Report a bug' }))
    await user.click(screen.getByRole('button', { name: 'Send report' }))

    expect(screen.getByText('Describe what went wrong')).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
  })

  it('shows the server error and keeps the draft', async () => {
    const user = userEvent.setup()
    server.use(
      http.post(REPORTS_URL, () =>
        HttpResponse.json({ message: 'Slow down' }, { status: 429 })
      )
    )
    renderWithProviders(<BugReportButton />)

    await user.click(screen.getByRole('button', { name: 'Report a bug' }))
    await user.type(screen.getByLabelText(/What went wrong/), 'Broken')
    await user.click(screen.getByRole('button', { name: 'Send report' }))

    expect(await screen.findByText('Slow down')).toBeInTheDocument()
    expect(screen.getByLabelText(/What went wrong/)).toHaveValue('Broken')
  })
})

describe('SuggestionButton', () => {
  it('sends no diagnostics', async () => {
    const user = userEvent.setup()
    const bodies = captureSubmissions()
    renderWithProviders(<SuggestionButton />)

    await user.click(screen.getByRole('button', { name: 'Suggest an idea' }))
    expect(
      screen.queryByText('What this report includes')
    ).not.toBeInTheDocument()
    await user.type(screen.getByLabelText(/Your idea/), 'Dark mode plots')
    await user.click(screen.getByRole('button', { name: 'Send suggestion' }))

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toEqual({
      kind: 'suggestion',
      body: 'Dark mode plots',
      page_url: expect.any(String)
    })
  })
})
