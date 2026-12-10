import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLiveAuth } from '../auth/LiveAuthContext'
import { ConferenceAccessContext, type AccessState, type ConferenceAccessValue } from './conferenceAccessContext'

const rpcResults: Record<string, AccessState> = {
  verified: 'eligible',
  not_matched: 'not-matched',
  unverified_email: 'unverified-email',
  unavailable: 'unavailable',
}

/**
 * Determines what the signed-in account may do in this conference. The
 * database remains authoritative: this only mirrors the result of the
 * membership RPC and the caller's own admin assignment for display.
 * State resets whenever the signed-in identity changes.
 */
export function ConferenceAccessProvider({ conferenceId, children }: { conferenceId: string; children: ReactNode }) {
  const auth = useLiveAuth()
  const userId = auth?.status === 'signed-in' ? (auth.user?.id ?? null) : null
  const client = auth?.client ?? null
  const [state, setState] = useState<{ identity: string; access: AccessState; adminAssigned: boolean } | null>(null)
  const [nonce, setNonce] = useState(0)
  const requestId = useRef(0)
  // Results belong to one identity in one conference; a re-check keeps showing
  // the previous result for that identity until the new one arrives.
  const identity = `${conferenceId}:${userId ?? 'guest'}`

  useEffect(() => {
    if (!client || !userId) return
    const id = ++requestId.current
    void (async () => {
      const [membership, admin] = await Promise.all([
        client.rpc('verify_conference_membership', { p_conference_id: conferenceId }),
        client
          .from('conference_admins')
          .select('conference_id')
          .eq('conference_id', conferenceId)
          .eq('user_id', userId)
          .maybeSingle(),
      ])
      if (id !== requestId.current) return
      const access: AccessState = membership.error ? 'error' : (rpcResults[membership.data ?? ''] ?? 'error')
      setState({ identity, access, adminAssigned: !admin.error && Boolean(admin.data) })
    })().catch(() => {
      if (id === requestId.current) setState({ identity, access: 'error', adminAssigned: false })
    })
  }, [client, userId, conferenceId, identity, nonce])

  // Re-check when the person returns to the tab or the connection returns
  // (revocations apply immediately in the database).
  useEffect(() => {
    if (!userId) return
    const recheck = () => setNonce((n) => n + 1)
    const onVisible = () => {
      if (document.visibilityState === 'visible') recheck()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', recheck)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', recheck)
    }
  }, [userId])

  const refresh = useCallback(() => setNonce((n) => n + 1), [])

  const current = state && state.identity === identity ? state : null
  const value = useMemo<ConferenceAccessValue>(
    () => ({
      access: !userId ? 'guest' : (current?.access ?? 'checking'),
      adminAssigned: Boolean(userId && current?.adminAssigned),
      refresh,
    }),
    [userId, current, refresh],
  )

  return <ConferenceAccessContext.Provider value={value}>{children}</ConferenceAccessContext.Provider>
}
