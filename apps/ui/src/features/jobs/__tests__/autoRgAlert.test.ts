import { describe, it, expect } from 'vitest'
import { autoRgAlert } from '../autoRgAlert'

describe('autoRgAlert', () => {
  it('warns, with the server message, when the data have no Guinier region', () => {
    expect(
      autoRgAlert({
        status: 422,
        data: { message: 'No Guinier region.', reason: 'no_guinier_region' }
      })
    ).toEqual({ severity: 'warning', message: 'No Guinier region.' })
  })

  it('reports other server failures as errors', () => {
    expect(
      autoRgAlert({
        status: 422,
        data: { message: 'Bad file.', reason: 'invalid_data' }
      })
    ).toEqual({ severity: 'error', message: 'Bad file.' })
  })

  it('falls back to a readable message, not [object Object]', () => {
    const { severity, message } = autoRgAlert({ status: 500, data: {} })
    expect(severity).toBe('error')
    expect(message).toMatch(/^Failed to calculate Rg/)
    expect(message).not.toContain('[object Object]')
  })
})
