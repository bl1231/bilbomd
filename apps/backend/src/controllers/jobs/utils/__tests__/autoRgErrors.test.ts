import { describe, it, expect } from 'vitest'
import {
  AUTORG_HINTS,
  AutoRgError,
  autoRgErrorResponse,
  parseAutoRgFailure
} from '../autoRgErrors.js'

describe('parseAutoRgFailure', () => {
  it('reads the reason and message autorg.py writes on failure', () => {
    const failure = parseAutoRgFailure(
      JSON.stringify({
        error: 'no_guinier_region',
        message: 'No acceptable Guinier region was found.'
      })
    )
    expect(failure).toBeInstanceOf(AutoRgError)
    expect(failure?.reason).toBe('no_guinier_region')
    expect(failure?.message).toBe('No acceptable Guinier region was found.')
  })

  it('falls back to a generic message when none is given', () => {
    const failure = parseAutoRgFailure(
      JSON.stringify({ error: 'invalid_data' })
    )
    expect(failure?.reason).toBe('invalid_data')
    expect(failure?.message).toBe(
      'Rg could not be estimated from the SAXS data.'
    )
  })

  it.each([
    ['successful results', JSON.stringify({ rg: 30, rg_min: 25, rg_max: 45 })],
    ['an unknown reason', JSON.stringify({ error: 'segfault', message: 'x' })],
    ['text that is not JSON', 'Traceback (most recent call last)'],
    ['JSON that is not an object', '"no_guinier_region"']
  ])('ignores %s', (_label, content) => {
    expect(parseAutoRgFailure(content)).toBeUndefined()
  })
})

describe('autoRgErrorResponse', () => {
  it('answers 422 with the reason and what to do instead', () => {
    const error = new AutoRgError('no_guinier_region', 'No Guinier region.')
    expect(autoRgErrorResponse(error, AUTORG_HINTS.form)).toEqual({
      status: 422,
      body: {
        message: `No Guinier region. ${AUTORG_HINTS.form}`,
        reason: 'no_guinier_region'
      }
    })
  })

  it('leaves other errors to the caller', () => {
    expect(
      autoRgErrorResponse(new Error('disk full'), AUTORG_HINTS.form)
    ).toBeUndefined()
    expect(autoRgErrorResponse('oops', AUTORG_HINTS.form)).toBeUndefined()
  })
})

describe('AUTORG_HINTS', () => {
  // maybeAutoCalculateRg runs AutoRg again unless all three are sent
  it('asks API clients for rg as well as the range', () => {
    expect(AUTORG_HINTS.api).toContain('rg, rg_min and rg_max')
  })
})
