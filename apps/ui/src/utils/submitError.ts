export interface SubmitError {
  message: string
  details: string[]
  ligand?: string
}

interface ApiErrorBody {
  message?: unknown
  errors?: unknown
}

const DEFAULT_MESSAGE = 'An error occurred during submission.'

// Pull a user-facing message out of an RTK Query mutation error. Job
// submission endpoints answer a failed validation with
// `{ message: 'Validation failed', errors: [{ path, message }] }`, and the
// per-field messages are the part that tells the user what to fix.
export const getSubmitError = (
  error: unknown,
  fallback: string = DEFAULT_MESSAGE
): SubmitError => {
  const data =
    typeof error === 'object' && error !== null && 'data' in error
      ? (error as { data?: unknown }).data
      : undefined
  const body =
    typeof data === 'object' && data !== null ? (data as ApiErrorBody) : {}

  const message =
    typeof body.message === 'string' && body.message.trim()
      ? body.message
      : fallback

  const details = new Set<string>()
  let ligand: string | undefined
  const errors: unknown[] = Array.isArray(body.errors) ? body.errors : []
  for (const entry of errors) {
    if (typeof entry !== 'object' || entry === null) continue
    if (
      'message' in entry &&
      typeof entry.message === 'string' &&
      entry.message.trim() &&
      entry.message !== message
    ) {
      details.add(entry.message)
    }
    if (
      'path' in entry &&
      entry.path === 'sdf_files' &&
      'resname' in entry &&
      typeof entry.resname === 'string'
    ) {
      ligand ??= entry.resname
    }
  }
  return { message, details: [...details], ...(ligand && { ligand }) }
}
