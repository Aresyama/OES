import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { TypedSupabaseClient } from '../lib/supabase'
import { classifyAuthError } from './authErrors'
import { normalizeCode, normalizeEmail } from './email'
import { mfaVerifiedAtFromToken } from './mfaToken'
import { LiveAuthContext, type AssuranceLevel, type AuthActionResult, type LiveAuthValue, type LiveUser } from './LiveAuthContext'

function userFromSession(session: Session | null): LiveUser | null {
  if (!session?.user) return null
  return { id: session.user.id, email: session.user.email ?? null }
}

/**
 * Supabase Auth state for live mode. Uses Supabase's own session persistence,
 * token refresh and cross-tab synchronization; stores nothing itself and never
 * logs sessions, emails or codes.
 */
export function LiveAuthProvider({ client, children }: { client: TypedSupabaseClient; children: ReactNode }) {
  const [status, setStatus] = useState<LiveAuthValue['status']>('initializing')
  const [user, setUser] = useState<LiveUser | null>(null)
  const [aal, setAal] = useState<AssuranceLevel | null>(null)
  const [mfaVerifiedAt, setMfaVerifiedAt] = useState<number | null>(null)
  const profileInitialized = useRef<string | null>(null)

  const refreshAssurance = useCallback(async () => {
    const { data } = await client.auth.mfa.getAuthenticatorAssuranceLevel()
    setAal(data?.currentLevel === 'aal2' ? 'aal2' : data?.currentLevel === 'aal1' ? 'aal1' : null)
  }, [client])

  const applySession = useCallback(
    (session: Session | null) => {
      const next = userFromSession(session)
      setUser((prev) => (prev?.id === next?.id && prev?.email === next?.email ? prev : next))
      setStatus(next ? 'signed-in' : 'signed-out')
      setMfaVerifiedAt(mfaVerifiedAtFromToken(session?.access_token))
      if (!next) {
        setAal(null)
        profileInitialized.current = null
        return
      }
      void refreshAssurance()
      // Minimal account record: no names, no attendee profile, no directory, no eligibility.
      if (profileInitialized.current !== next.id) {
        profileInitialized.current = next.id
        // Query builders are lazy: .then() is what sends the request. Failure is
        // non-fatal (the row is retried on the next sign-in or session restore).
        void client
          .from('user_profiles')
          .upsert({ user_id: next.id }, { onConflict: 'user_id', ignoreDuplicates: true })
          .then(({ error }) => {
            if (error) profileInitialized.current = null
          })
      }
    },
    [client, refreshAssurance],
  )

  useEffect(() => {
    let active = true
    client.auth
      .getSession()
      .then(({ data }) => active && applySession(data.session))
      .catch(() => active && applySession(null))
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      // Defer work out of the callback, as recommended by supabase-js.
      window.setTimeout(() => active && applySession(session), 0)
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [client, applySession])

  const requestCode = useCallback(
    async (email: string, captchaToken?: string | null): Promise<AuthActionResult> => {
      try {
        const { error } = await client.auth.signInWithOtp({
          email: normalizeEmail(email),
          options: { shouldCreateUser: true, ...(captchaToken ? { captchaToken } : {}) },
        })
        return error ? { ok: false, error: classifyAuthError(error) } : { ok: true }
      } catch (error) {
        return { ok: false, error: classifyAuthError(error) }
      }
    },
    [client],
  )

  const verifyCode = useCallback(
    async (email: string, code: string): Promise<AuthActionResult> => {
      try {
        const { data, error } = await client.auth.verifyOtp({
          email: normalizeEmail(email),
          token: normalizeCode(code),
          type: 'email',
        })
        if (error || !data.session) return { ok: false, error: error ? classifyAuthError(error) : 'invalid-code' }
        applySession(data.session)
        return { ok: true }
      } catch (error) {
        return { ok: false, error: classifyAuthError(error) }
      }
    },
    [client, applySession],
  )

  const signOut = useCallback(async () => {
    try {
      await client.auth.signOut({ scope: 'local' })
    } finally {
      applySession(null)
    }
  }, [client, applySession])

  const value = useMemo<LiveAuthValue>(
    () => ({ status, user, aal, mfaVerifiedAt, client, requestCode, verifyCode, signOut, refreshAssurance }),
    [status, user, aal, mfaVerifiedAt, client, requestCode, verifyCode, signOut, refreshAssurance],
  )

  return <LiveAuthContext.Provider value={value}>{children}</LiveAuthContext.Provider>
}
