import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@bilbomd/mongodb-schema', () => ({
  User: { find: vi.fn() }
}))

import { User } from '@bilbomd/mongodb-schema'
import { staffRecipients } from '../staffRecipients.js'

const adminsReturning = (admins: unknown[]) =>
  vi.mocked(User.find).mockReturnValue({
    select: () => ({ lean: () => Promise.resolve(admins) })
  } as never)

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllEnvs())

describe('staffRecipients', () => {
  it('uses BILBOMD_STAFF_EMAILS when set', async () => {
    vi.stubEnv('BILBOMD_STAFF_EMAILS', 'a@x.org, b@x.org  c@x.org')

    expect(await staffRecipients()).toEqual(['a@x.org', 'b@x.org', 'c@x.org'])
    expect(User.find).not.toHaveBeenCalled()
  })

  it('falls back to active Admins, without duplicates', async () => {
    vi.stubEnv('BILBOMD_STAFF_EMAILS', '')
    adminsReturning([
      { email: 'boss@x.org' },
      { email: 'Boss@x.org' },
      {},
      { email: 'ops@x.org' }
    ])

    expect(await staffRecipients()).toEqual(['boss@x.org', 'ops@x.org'])
    expect(User.find).toHaveBeenCalledWith({ roles: 'Admin', active: true })
  })
})
