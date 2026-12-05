import type { Middleware } from '@reduxjs/toolkit'
import { jwtDecode } from 'jwt-decode'
import { clearDiagnostics } from 'utils/diagnostics'

interface AuthSlice {
  auth?: { token?: string | null }
}

const usernameOf = (token: string | null | undefined): string | null => {
  if (!token) return null
  try {
    return (
      jwtDecode<{ UserInfo?: { username?: string } }>(token).UserInfo
        ?.username ?? null
    )
  } catch {
    return null
  }
}

/** Forgets recorded failed requests and page errors whenever the signed-in
 * user changes away from someone: logout, or signing straight in as another
 * account. A token refresh for the same user keeps them, and so does signing
 * in from signed out, so errors from before login can still be reported. */
export const createDiagnosticsIdentityMiddleware = (): Middleware => {
  let current: string | null = null
  return (store) => (next) => (action) => {
    const result = next(action)
    const user = usernameOf((store.getState() as AuthSlice).auth?.token)
    if (user !== current) {
      if (current !== null) clearDiagnostics()
      current = user
    }
    return result
  }
}
