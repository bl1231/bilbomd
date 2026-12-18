// Why autorg.py could not produce an Rg. It writes
// {"error": <reason>, "message": <text>} to its output file and exits non-zero.
export type AutoRgFailureReason = 'no_guinier_region' | 'invalid_data'

const AUTORG_FAILURE_REASONS: readonly AutoRgFailureReason[] = [
  'no_guinier_region',
  'invalid_data'
]

/** autorg.py ran but could not estimate Rg from the data. */
export class AutoRgError extends Error {
  readonly reason: AutoRgFailureReason

  constructor(reason: AutoRgFailureReason, message: string) {
    super(message)
    this.name = 'AutoRgError'
    this.reason = reason
  }
}

/** Read the failure autorg.py reported in its output file, if any. */
export const parseAutoRgFailure = (
  fileContent: string
): AutoRgError | undefined => {
  try {
    const parsed: unknown = JSON.parse(fileContent)
    if (!parsed || typeof parsed !== 'object') return undefined
    const { error, message } = parsed as { error?: unknown; message?: unknown }
    if (
      typeof error !== 'string' ||
      !(AUTORG_FAILURE_REASONS as readonly string[]).includes(error)
    ) {
      return undefined
    }
    return new AutoRgError(
      error as AutoRgFailureReason,
      typeof message === 'string' && message
        ? message
        : 'Rg could not be estimated from the SAXS data.'
    )
  } catch {
    return undefined
  }
}

// What the user can do instead, by where AutoRg was needed
export const AUTORG_HINTS = {
  // Classic and SANS forms, which have Rg Min / Rg Max fields
  form: 'You can still submit the job: enter Rg, Rg Min and Rg Max yourself.',
  // API submissions of Classic jobs: AutoRg is skipped only when all three
  // values are sent (see maybeAutoCalculateRg)
  api: 'Provide rg, rg_min and rg_max in the request to submit the job anyway.',
  // Job types that always estimate Rg from the data
  automatic:
    'This job type needs an automatic Rg estimate. A BilboMD Classic job lets you enter Rg, Rg Min and Rg Max yourself.'
} as const

/**
 * The HTTP response for an AutoRg failure, or undefined when the error is not
 * one. Failures caused by the data are the client's to fix (422).
 */
export const autoRgErrorResponse = (
  error: unknown,
  hint: string
):
  | { status: number; body: { message: string; reason: AutoRgFailureReason } }
  | undefined => {
  if (!(error instanceof AutoRgError)) return undefined
  return {
    status: 422,
    body: { message: `${error.message} ${hint}`, reason: error.reason }
  }
}
