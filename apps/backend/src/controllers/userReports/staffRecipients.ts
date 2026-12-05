import { User } from '@bilbomd/mongodb-schema'

// Comma- or space-separated addresses; empty means "every active Admin"
const configuredStaff = (): string[] =>
  (process.env.BILBOMD_STAFF_EMAILS ?? '')
    .split(/[\s,]+/)
    .map((address) => address.trim())
    .filter(Boolean)

/** Who hears about bug reports and suggestions. BILBOMD_STAFF_EMAILS wins;
 * without it every active Admin does, so no report silently goes nowhere. */
const staffRecipients = async (): Promise<string[]> => {
  const configured = configuredStaff()
  if (configured.length > 0) return configured
  const admins = await User.find({ roles: 'Admin', active: true })
    .select('email')
    .lean<{ email?: string }[]>()
  const seen = new Set<string>()
  return admins
    .map((admin) => admin.email)
    .filter((email): email is string => {
      if (!email || seen.has(email.toLowerCase())) return false
      seen.add(email.toLowerCase())
      return true
    })
}

export { staffRecipients }
