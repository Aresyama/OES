import { createContext, useContext } from 'react'
import type { TypedSupabaseClient } from '../lib/supabase'
import type { AuthErrorKind } from './authErrors'

export interface LiveUser {
  id: string
  /** Current verified sign-in email; shown only to its owner. */
  email: string | null
}

export type LiveAuthStatus = 'initializing' | 'signed-out' | 'signed-in'
export type AssuranceLevel = 'aal1' | 'aal2'
export type AuthActionResult = { ok: true } | { ok: false; error: AuthErrorKind }

export interface LiveAuthValue {
  status: LiveAuthStatus
  user: LiveUser | null
  /** Current session assurance level (aal2 after MFA). */
  aal: AssuranceLevel | null
  /** When the session last completed MFA (ms since epoch, from the token's amr claim), or null. */
  mfaVerifiedAt: number | null
  client: TypedSupabaseClient
  requestCode: (email: string, captchaToken?: string | null) => Promise<AuthActionResult>
  verifyCode: (email: string, code: string) => Promise<AuthActionResult>
  signOut: () => Promise<void>
  refreshAssurance: () => Promise<void>
}

export const LiveAuthContext = createContext<LiveAuthValue | null>(null)

/** Live authentication, or null in prototype mode. */
export function useLiveAuth(): LiveAuthValue | null {
  return useContext(LiveAuthContext)
}

export function useRequiredLiveAuth(): LiveAuthValue {
  const value = useContext(LiveAuthContext)
  if (!value) throw new Error('Live authentication is not available in prototype mode')
  return value
}
