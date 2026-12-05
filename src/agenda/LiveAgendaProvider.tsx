import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useConferenceAccess } from '../access/conferenceAccessContext'
import { useRequiredLiveAuth } from '../auth/LiveAuthContext'
import { compareSessions, findConflicts, isCanceled, overlappingSessions } from '../data/selectors'
import type { Session } from '../data/types'
import { AgendaContext, type AgendaStatus, type AgendaValue, useAnnounce, useConferenceData, useSignInPrompt } from '../state/contexts'
import { agendaCopy, pendingSaveCopy, useLiveAgenda, type MutationOutcome } from './useLiveAgenda'

/**
 * Live-mode agenda behind the existing AgendaContext: saved entries come from
 * Supabase, session details from the published public content (by stable
 * session id), so schedule changes appear in the agenda automatically.
 * Additions require current conference eligibility (also enforced by RLS);
 * owners who are no longer eligible can still review and remove entries.
 */
export function LiveAgendaProvider({ conferenceId, children }: { conferenceId: string; children: ReactNode }) {
  const auth = useRequiredLiveAuth()
  const access = useConferenceAccess()
  const index = useConferenceData()
  const announce = useAnnounce()
  const { requestSignIn } = useSignInPrompt()
  const userId = auth.status === 'signed-in' ? (auth.user?.id ?? null) : null
  const accessState = access?.access ?? 'guest'
  const refreshAccess = access?.refresh

  const latest = useRef<{ index: typeof index; savedIds: ReadonlySet<string>; add: (id: string) => void }>({
    index,
    savedIds: new Set(),
    add: () => {},
  })
  const [failure, setFailure] = useState<{ key: string; sessionId: string; message: string } | null>(null)
  const failureKey = `${conferenceId}:${userId ?? ''}`

  const onMutation = useCallback(
    ({ op, sessionId, ok, denied }: MutationOutcome) => {
      if (ok) {
        setFailure((prev) => (prev?.sessionId === sessionId ? null : prev))
        if (op === 'remove') {
          announce(agendaCopy.removed)
          return
        }
        const { index: current, savedIds: saved } = latest.current
        const session = current.sessionsById.get(sessionId)
        const others = [...saved].map((id) => current.sessionsById.get(id)).filter((s): s is Session => Boolean(s))
        const overlaps = session ? overlappingSessions(session, others) : []
        announce(overlaps.length ? `${agendaCopy.added} It overlaps with ${overlaps.map((o) => o.title).join(', ')}.` : agendaCopy.added)
        return
      }
      const message = op === 'add' ? agendaCopy.saveFailed : agendaCopy.removeFailed
      announce(message)
      setFailure({ key: failureKey, sessionId, message })
      // A refused write may mean eligibility changed; re-check it.
      if (denied) refreshAccess?.()
    },
    [announce, refreshAccess, failureKey],
  )

  const data = useLiveAgenda({ client: auth.client, conferenceId, userId, contentVersion: index, onMutation })
  const { savedIds, pendingIds, add, remove, refresh: refreshAgenda } = data
  const canAdd = accessState === 'eligible'

  useEffect(() => {
    latest.current = { index, savedIds, add }
  }, [index, savedIds, add])

  /** Completes a save requested before sign-in, re-checking the session first. */
  const completePendingSave = useCallback((sessionId: string): string => {
    const { index: current, savedIds: saved, add: addNow } = latest.current
    const session = current.sessionsById.get(sessionId)
    if (!session) return pendingSaveCopy.unavailable
    if (isCanceled(session)) return pendingSaveCopy.canceled
    if (saved.has(sessionId)) return pendingSaveCopy.alreadySaved
    addNow(sessionId)
    return pendingSaveCopy.adding(session.title)
  }, [])

  const toggle = useCallback(
    (session: Session) => {
      if (pendingIds.has(session.id)) return
      if (savedIds.has(session.id)) {
        remove(session.id)
        return
      }
      if (isCanceled(session)) return
      if (!canAdd) {
        requestSignIn({
          title: pendingSaveCopy.prompt,
          description: pendingSaveCopy.promptText,
          onSignedIn: () => completePendingSave(session.id),
        })
        return
      }
      add(session.id)
    },
    [pendingIds, savedIds, canAdd, remove, add, requestSignIn, completePendingSave],
  )

  const value = useMemo<AgendaValue>(() => {
    const sessions = [...savedIds]
      .map((id) => index.sessionsById.get(id))
      .filter((s): s is Session => Boolean(s))
      .sort(compareSessions)
    const unavailableIds = [...savedIds].filter((id) => !index.sessionsById.has(id)).sort()
    const status: AgendaStatus = !userId
      ? 'guest'
      : accessState === 'checking' || data.status === 'loading'
        ? 'checking'
        : data.status === 'error'
          ? 'error'
          : canAdd
            ? 'ready'
            : 'restricted'
    return {
      status,
      sessionIds: userId ? savedIds : null,
      sessions: userId ? sessions : [],
      unavailableIds: userId ? unavailableIds : [],
      conflicts: findConflicts(sessions.filter((s) => !isCanceled(s))),
      isSaved: (id) => Boolean(userId) && savedIds.has(id),
      isPending: (id) => pendingIds.has(id),
      toggle,
      remove: (id) => {
        if (savedIds.has(id) && !pendingIds.has(id)) remove(id)
      },
      clear: () => {},
      refresh: refreshAgenda,
      failure: failure && failure.key === failureKey ? { sessionId: failure.sessionId, message: failure.message } : null,
      stale: data.stale,
      lastUpdated: data.lastUpdated,
      storage: 'account',
    }
  }, [savedIds, pendingIds, index, userId, accessState, canAdd, data.status, data.stale, data.lastUpdated, toggle, remove, refreshAgenda, failure, failureKey])

  return <AgendaContext.Provider value={value}>{children}</AgendaContext.Provider>
}
