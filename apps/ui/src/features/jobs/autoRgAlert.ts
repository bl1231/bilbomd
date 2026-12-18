import { getErrorMessage } from 'utils/apiError'

export interface AutoRgAlert {
  severity: 'warning' | 'error'
  message: string
}

const FALLBACK =
  'Failed to calculate Rg from the *.dat file. Please check the file format and try again, or enter Rg, Rg Min and Rg Max yourself.'

/**
 * What to show when AutoRg fails. When the data simply have no usable
 * Guinier region the user can still enter the Rg range by hand, so that is a
 * warning; anything else is an error.
 */
export const autoRgAlert = (err: unknown): AutoRgAlert => {
  const data =
    err && typeof err === 'object'
      ? (err as { data?: unknown }).data
      : undefined
  const reason =
    data && typeof data === 'object'
      ? (data as { reason?: unknown }).reason
      : undefined
  return {
    severity: reason === 'no_guinier_region' ? 'warning' : 'error',
    message: getErrorMessage(err, FALLBACK)
  }
}
