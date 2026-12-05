import { describe, it, expect, beforeEach } from 'vitest'
import { setupStore } from 'app/store'
import { logOut, setCredentials } from 'slices/authSlice'
import {
  clearDiagnostics,
  collectDiagnostics,
  recordPageError
} from 'utils/diagnostics'

// Unsigned JWTs are enough: the middleware only reads the username
const tokenFor = (username: string, iat = 1) => {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, '')
  return `${encode({ alg: 'none' })}.${encode({
    UserInfo: { username, roles: ['User'], email: `${username}@x.org` },
    iat
  })}.`
}

const errorCount = () => collectDiagnostics().js_errors.length

beforeEach(() => clearDiagnostics())

describe('diagnostics identity middleware', () => {
  it('keeps errors from before signing in', () => {
    const store = setupStore()
    recordPageError('before login')

    store.dispatch(setCredentials({ accessToken: tokenFor('alice') }))

    expect(errorCount()).toBe(1)
  })

  it('keeps them across a token refresh for the same user', () => {
    const store = setupStore()
    store.dispatch(setCredentials({ accessToken: tokenFor('alice', 1) }))
    recordPageError('boom')

    store.dispatch(setCredentials({ accessToken: tokenFor('alice', 2) }))

    expect(errorCount()).toBe(1)
  })

  it('forgets them when signing straight in as someone else', () => {
    const store = setupStore()
    store.dispatch(setCredentials({ accessToken: tokenFor('alice') }))
    recordPageError("alice's error")

    store.dispatch(setCredentials({ accessToken: tokenFor('bob') }))

    expect(errorCount()).toBe(0)
  })

  it('forgets them on logout', () => {
    const store = setupStore()
    store.dispatch(setCredentials({ accessToken: tokenFor('alice') }))
    recordPageError("alice's error")

    store.dispatch(logOut())

    expect(errorCount()).toBe(0)
  })
})
