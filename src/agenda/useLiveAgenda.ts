import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { TypedSupabaseClient } from '../lib/supabase'

export const AGENDA_STALE_MS = 60_000

export const agendaCopy = {
  added: 'Added to My Agenda.',
  removed: 'Removed from My Agenda.',
  saveFailed: "We couldn't save this session. Please check your connection and try again.",
  removeFailed: "We couldn't remove this session. Please try again.",
} as const

export const pendingSaveCopy = {
  prompt: 'Sign in to create your personal agenda.',
  promptText: 'Sign in with the email address you used to register. After your registration is verified, the session is saved.',
  unavailable: 'This session is no longer available, so it was not added to My Agenda.',
  canceled: 'This session has been canceled, so it was not added to My Agenda.',
  alreadySaved: 'This session is already in My Agenda.',
  adding: (title: string) => `Adding ${title} to My Agenda.`,
} as const

type Op = 'add' | 'remove'

export interface MutationOutcome {
  op: Op
  sessionId: string
  ok: boolean
  /** The database refused the write (for example, eligibility was revoked). */
  denied: boolean
}

interface Options {
  client: TypedSupabaseClient | null
  conferenceId: string
  userId: string | null
  /** Changes whenever public content refreshes; used to piggyback agenda refreshes. */
  contentVersion: unknown
  onMutation: (outcome: MutationOutcome) => void
}

interface ServerState {
  key: string
  /** Saved session ids confirmed by the server. Null until the first successful load. */
  ids: ReadonlySet<string> | null
  lastUpdated: Date | null
  stale: boolean
  failed: boolean
}

export interface LiveAgendaData {
  status: 'idle' | 'loading' | 'ready' | 'error'
  /** Confirmed entries with pending adds included and pending removals excluded. */
  savedIds: ReadonlySet<string>
  pendingIds: ReadonlySet<string>
  stale: boolean
  lastUpdated: Date | null
  refresh: () => void
  add: (sessionId: string) => void
  remove: (sessionId: string) => void
}

const UNIQUE_VIOLATION = '23505'
const INSUFFICIENT_PRIVILEGE = '42501'

/**
 * The signed-in user's saved sessions for one conference, from
 * `agenda_entries` (owner-only RLS). Writes are per entry and optimistic:
 * pending changes overlay the confirmed server state, success updates it,
 * failure drops the overlay (restoring the previous state) and reconciles
 * with a fresh load. A load that started before a write finished is
 * discarded and repeated, so an older snapshot never overwrites a newer
 * write. Everything is keyed by conference and user: on sign-out or account
 * switch the previous user's agenda disappears immediately and late
 * responses are ignored. Nothing is written to browser storage.
 */
export function useLiveAgenda({ client, conferenceId, userId, contentVersion, onMutation }: Options): LiveAgendaData {
  const key = userId ? `${conferenceId}:${userId}` : ''
  const [server, setServer] = useState<ServerState | null>(null)
  const [pending, setPending] = useState<{ key: string; ops: ReadonlyMap<string, Op> }>({ key: '', ops: new Map() })
  const generation = useRef(0)
  const loading = useRef<number | null>(null)
  const reloadRequested = useRef(false)
  const inFlight = useRef(new Set<string>())
  const writes = useRef(0)
  const lastLoadAt = useRef(0)
  const loadRef = useRef<() => void>(() => {})
  const onMutationRef = useRef(onMutation)
  useEffect(() => {
    onMutationRef.current = onMutation
  }, [onMutation])

  const load = useCallback(() => {
    if (!client || !userId) return
    const gen = generation.current
    if (loading.current === gen) {
      reloadRequested.current = true
      return
    }
    loading.current = gen
    reloadRequested.current = false
    const writesAtStart = writes.current
    const settle = (result: { ids: Set<string> } | null) => {
      if (gen !== generation.current) return
      loading.current = null
      const overtaken = writes.current !== writesAtStart || inFlight.current.size > 0
      if (result && overtaken) {
        // A write happened while loading: this snapshot may be older than it.
        reloadRequested.current = true
      } else if (result) {
        lastLoadAt.current = Date.now()
        setServer({ key, ids: result.ids, lastUpdated: new Date(), stale: false, failed: false })
      } else {
        setServer((prev) =>
          prev && prev.key === key && prev.ids
            ? { ...prev, stale: true }
            : { key, ids: null, lastUpdated: null, stale: false, failed: true },
        )
      }
      if (reloadRequested.current && inFlight.current.size === 0) loadRef.current()
    }
    client
      .from('agenda_entries')
      .select('session_id')
      .eq('conference_id', conferenceId)
      .eq('user_id', userId)
      .then(
        ({ data, error }) => settle(error ? null : { ids: new Set((data ?? []).map((row) => row.session_id)) }),
        () => settle(null),
      )
  }, [client, conferenceId, userId, key])

  useEffect(() => {
    loadRef.current = load
  }, [load])

  // New user or conference: forget everything from the previous context.
  useEffect(() => {
    generation.current += 1
    loading.current = null
    reloadRequested.current = false
    inFlight.current = new Set()
    lastLoadAt.current = 0
    load()
  }, [load])

  // Return to the tab after the stale interval, and reconnect.
  useEffect(() => {
    if (!userId) return
    const onVisible = () => {
      if (document.visibilityState !== 'hidden' && Date.now() - lastLoadAt.current >= AGENDA_STALE_MS) load()
    }
    const onOnline = () => load()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [userId, load])

  // Ride along with the public-content refresh instead of polling separately.
  useEffect(() => {
    if (lastLoadAt.current && Date.now() - lastLoadAt.current >= AGENDA_STALE_MS - 5_000) load()
  }, [contentVersion, load])

  const mutate = useCallback(
    (op: Op, sessionId: string) => {
      if (!client || !userId || inFlight.current.has(sessionId)) return
      const gen = generation.current
      inFlight.current.add(sessionId)
      writes.current += 1
      setPending((prev) => {
        const ops = new Map(prev.key === key ? prev.ops : [])
        ops.set(sessionId, op)
        return { key, ops }
      })
      const table = client.from('agenda_entries')
      const request =
        op === 'add'
          ? table.insert({ conference_id: conferenceId, user_id: userId, session_id: sessionId })
          : table.delete().eq('conference_id', conferenceId).eq('user_id', userId).eq('session_id', sessionId)

      const finish = (error: { code?: string } | null | 'network') => {
        if (gen !== generation.current) return
        inFlight.current.delete(sessionId)
        writes.current += 1
        // Saving an already saved session and removing an already removed one both succeed.
        const ok = error === null || (op === 'add' && error !== 'network' && error.code === UNIQUE_VIOLATION)
        const denied = error !== null && error !== 'network' && error.code === INSUFFICIENT_PRIVILEGE
        if (ok) {
          setServer((prev) => {
            if (!prev || prev.key !== key || !prev.ids) return prev
            const ids = new Set(prev.ids)
            if (op === 'add') ids.add(sessionId)
            else ids.delete(sessionId)
            return { ...prev, ids }
          })
        }
        setPending((prev) => {
          if (prev.key !== key) return prev
          const ops = new Map(prev.ops)
          ops.delete(sessionId)
          return { key, ops }
        })
        onMutationRef.current({ op, sessionId, ok, denied })
        // A failed or uncertain write is reconciled with the server.
        if (!ok) reloadRequested.current = true
        if (reloadRequested.current && inFlight.current.size === 0) load()
      }
      request.then(
        ({ error }) => finish(error ? { code: error.code } : null),
        () => finish('network'),
      )
    },
    [client, conferenceId, userId, key, load],
  )

  const add = useCallback((sessionId: string) => mutate('add', sessionId), [mutate])
  const remove = useCallback((sessionId: string) => mutate('remove', sessionId), [mutate])

  const current = server && server.key === key ? server : null
  const ops = pending.key === key ? pending.ops : null

  const savedIds = useMemo(() => {
    const ids = new Set(current?.ids ?? [])
    for (const [id, op] of ops ?? []) {
      if (op === 'add') ids.add(id)
      else ids.delete(id)
    }
    return ids
  }, [current, ops])
  const pendingIds = useMemo(() => new Set(ops?.keys() ?? []), [ops])

  return {
    status: !userId ? 'idle' : current?.ids ? 'ready' : current?.failed ? 'error' : 'loading',
    savedIds,
    pendingIds,
    stale: current?.stale ?? false,
    lastUpdated: current?.lastUpdated ?? null,
    refresh: load,
    add,
    remove,
  }
}
