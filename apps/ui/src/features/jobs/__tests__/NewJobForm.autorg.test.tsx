import { MemoryRouter } from 'react-router'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('features/mwcheck/MwCheck', () => ({ default: () => null }))
vi.mock('./../SAXSGuinierPlot', () => ({ default: () => null }))

// AutoRg answers only when the test says so
const autoRg = vi.hoisted(() => ({
  resolve: (_: unknown) => {},
  reject: (_: unknown) => {},
  requested: false
}))
vi.mock('../../../slices/jobsApiSlice', () => ({
  useAddNewJobMutation: () => [vi.fn(), { isSuccess: false }],
  useCalculateAutoRgMutation: () => [
    () => ({
      unwrap: () =>
        new Promise((resolve, reject) => {
          autoRg.resolve = resolve
          autoRg.reject = reject
          autoRg.requested = true
        })
    }),
    { isLoading: false }
  ]
}))
vi.mock('../../../slices/publicJobsApiSlice', () => ({
  useAddNewPublicJobMutation: () => [vi.fn(), { isSuccess: false }],
  useGetClassicExampleConstraintsQuery: () => ({ isLoading: true })
}))
vi.mock('../../../slices/configsApiSlice', () => ({
  useGetConfigsQuery: () => ({ data: { useNersc: 'false' }, isLoading: false })
}))
// The SAXS file is checked elsewhere; here it only has to pass
vi.mock('schemas/ValidationFunctions', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  analyzeSaxsFile: async () => ({
    valid: true,
    points: [{ q: 0.01, intensity: 1, error: 0.1 }],
    warnings: []
  })
}))
vi.mock('schemas/ExpdataSchema', () => ({
  expdataFileSchema: { isValid: async () => true }
}))

import NewJobForm from '../NewJobForm'

describe('NewJobForm AutoRg', () => {
  beforeEach(() => {
    autoRg.resolve = () => {}
    autoRg.reject = () => {}
    autoRg.requested = false
  })

  it('keeps what was changed while AutoRg ran', async () => {
    const user = userEvent.setup()
    render(<NewJobForm />, { wrapper: MemoryRouter })
    const datInput = document.getElementById(
      'dat_file-file-upload'
    ) as HTMLInputElement
    await user.upload(datInput, new File(['0.01 1 0.1'], 'data.dat'))

    // Typed while AutoRg is still running
    await user.type(screen.getByLabelText('Title'), 'my-job')
    autoRg.resolve({ rg: 30, rg_min: 24, rg_max: 45, qmin: 0.01, qmax: 0.03 })

    await waitFor(() =>
      expect(screen.getByLabelText('Rg Min')).toHaveValue('24')
    )
    expect(screen.getByLabelText('Rg Max')).toHaveValue('45')
    expect(screen.getByLabelText('Title')).toHaveValue('my-job')
  })

  it('validates the Rg values AutoRg fills in', async () => {
    const user = userEvent.setup()
    render(<NewJobForm />, { wrapper: MemoryRouter })
    const datInput = document.getElementById(
      'dat_file-file-upload'
    ) as HTMLInputElement
    await user.upload(datInput, new File(['0.01 1 0.1'], 'data.dat'))
    await waitFor(() => expect(autoRg.requested).toBe(true))
    autoRg.resolve({ rg: 30, rg_min: 24, rg_max: 45, qmin: 0.01, qmax: 0.03 })

    await waitFor(() =>
      expect(screen.getByLabelText('Rg Max')).toHaveValue('45')
    )
    // Without clicking into the fields
    await waitFor(() => {
      expect(screen.getByLabelText('Rg Min')).not.toHaveAttribute(
        'aria-invalid',
        'true'
      )
      expect(screen.getByLabelText('Rg Max')).not.toHaveAttribute(
        'aria-invalid',
        'true'
      )
    })
    expect(
      screen.queryByText('Please provide a Minimum Rg value')
    ).not.toBeInTheDocument()
  })

  it('explains a missing Guinier region and lets the Rg range be typed', async () => {
    const user = userEvent.setup()
    render(<NewJobForm />, { wrapper: MemoryRouter })
    const datInput = document.getElementById(
      'dat_file-file-upload'
    ) as HTMLInputElement
    await user.upload(datInput, new File(['0.01 1 0.1'], 'data.dat'))
    await waitFor(() => expect(autoRg.requested).toBe(true))
    autoRg.reject({
      status: 422,
      data: {
        message:
          'No acceptable Guinier region was found in the SAXS data. You can still submit the job: enter Rg, Rg Min and Rg Max yourself.',
        reason: 'no_guinier_region'
      }
    })

    const alert = (
      await screen.findByText(/No acceptable Guinier region/)
    ).closest('[role="alert"]')
    expect(alert).toHaveTextContent('enter Rg, Rg Min and Rg Max yourself')
    expect(screen.getByLabelText('Rg Min')).toHaveValue('')

    // The backend requires rg too, so the form asks for it
    const rgField = screen.getByLabelText('Rg')
    expect(rgField).toHaveValue('')
    await user.type(rgField, '26')
    await user.tab()
    expect(rgField).toHaveValue('26')
    expect(rgField).not.toHaveAttribute('aria-invalid', 'true')

    await user.type(screen.getByLabelText('Rg Min'), '25')
    await user.type(screen.getByLabelText('Rg Max'), '39')
    expect(screen.getByLabelText('Rg Min')).toHaveValue('25')
    expect(screen.getByLabelText('Rg Max')).toHaveValue('39')
    await waitFor(() =>
      expect(screen.getByLabelText('Rg Max')).not.toHaveAttribute(
        'aria-invalid',
        'true'
      )
    )
  })

  it('keeps the Rg field hidden while AutoRg fills it in', async () => {
    const user = userEvent.setup()
    render(<NewJobForm />, { wrapper: MemoryRouter })
    const datInput = document.getElementById(
      'dat_file-file-upload'
    ) as HTMLInputElement
    await user.upload(datInput, new File(['0.01 1 0.1'], 'data.dat'))
    await waitFor(() => expect(autoRg.requested).toBe(true))
    autoRg.resolve({ rg: 30, rg_min: 24, rg_max: 45, qmin: 0.01, qmax: 0.03 })

    await waitFor(() =>
      expect(screen.getByLabelText('Rg Max')).toHaveValue('45')
    )
    expect(screen.queryByLabelText('Rg')).not.toBeInTheDocument()
  })
})
