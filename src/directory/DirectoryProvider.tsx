import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ConferenceDataSource, DirectoryViewer } from '../data/dataSource'
import type { AttendeeProfile } from '../data/types'
import { DirectoryContext, type DirectoryLookup, type DirectoryStatus, type DirectoryValue } from '../state/contexts'

/** Refresh interval while a directory page is open, and the return-to-tab threshold. */
export const DIRECTORY_REFRESH_MS = 60_000

/**
 * - eligible: verified attendee (the database confirms again on every load).
 * - checking: not known yet.
 * - ineligible: signed in without a verified registration.
 * - uncertain: the access check failed.
 */
export type DirectoryEligibility = 'eligible' | 'checking' | 'ineligible' | 'uncertain'

interface Props {
  source: () => ConferenceDataSource
  conferenceId: string
  viewer: DirectoryViewer
  eligibility: DirectoryEligibility
  /** Changes after the viewer's own directory-visible profile changes. */
  ownVersion: number
  /** The database no longer confirms eligibility; re-check access. */
  onDenied: () => void
  children: ReactNode
}

interface State {
  key: string
  profiles: AttendeeProfile[] | null
  lastSuccess: number
  failed: boolean
  /** Access ended during this session (denied by the database or lost eligibility). */
  revoked: boolean
  /** The organizers closed the directory; listings are cleared. */
  closed: boolean
}

const empty = (key: string, revoked = false): State => ({ key, profiles: null, lastSuccess: 0, failed: false, revoked, closed: false })

/**
 * Directory listings for the current viewer, held in memory only and keyed by
 * conference and account: nothing is written to browser storage or caches,
 * and the previous account's results disappear on sign-out or switch.
 * Results are cleared as soon as eligibility is lost or uncertain, and a
 * failed refresh hides earlier results until a later load succeeds (unlike
 * public content, private listings are never shown from a stale snapshot).
 * Loads never overlap;
 * a response for an earlier account, conference or eligibility is ignored.
 */
export function DirectoryProvider({ source, conferenceId, viewer, eligibility, ownVersion, onDenied, children }: Props) {
  const userId = viewer.kind === 'attendee' ? viewer.userId : null
  const key = userId ? `${conferenceId}:${userId}` : ''
  const [state, setState] = useState<State>(() => empty(key))
  const [watchers, setWatchers] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const generation = useRef(0)
  const loading = useRef(false)
  const again = useRef(false)
  const viewerRef = useRef(viewer)
  const onDeniedRef = useRef(onDenied)
  const eligible = eligibility === 'eligible'
  useEffect(() => {
    viewerRef.current = viewer
    onDeniedRef.current = onDenied
  }, [viewer, onDenied])

  const current = state.key === key ? state : empty(key)

  // New account or conference, or eligibility no longer confirmed: forget results immediately (during render).
  const [synced, setSynced] = useState({ key, eligibility })
  if (synced.key !== key || synced.eligibility !== eligibility) {
    setSynced({ key, eligibility })
    setRefreshing(false)
    setState((prev) => {
      if (prev.key !== key) return empty(key)
      if (eligible) return prev
      const hadAccess = prev.revoked || prev.lastSuccess > 0
      return { ...empty(key, eligibility === 'ineligible' && hadAccess), lastSuccess: prev.lastSuccess }
    })
  }
  // Responses to requests made before the change are ignored.
  const identity = useRef({ key, eligible })
  useEffect(() => {
    generation.current += 1
    loading.current = false
    again.current = false
    identity.current = { key, eligible }
  }, [key, eligibility, eligible])

  const loadRef = useRef<() => void>(() => {})

  const load = useCallback(() => {
    if (!userId || !eligible) return
    if (loading.current) {
      again.current = true
      return
    }
    const gen = generation.current
    loading.current = true
    setRefreshing(true)
    const finish = (apply: (prev: State) => State) => {
      if (gen !== generation.current) return
      loading.current = false
      setRefreshing(false)
      setState((prev) => apply(prev.key === key ? prev : empty(key)))
      if (again.current) {
        again.current = false
        loadRef.current()
      }
    }
    source()
      .listDirectory(conferenceId, viewerRef.current)
      .then(
        (result) => {
          if (result.status === 'closed') {
            finish(() => ({ ...empty(key), closed: true }))
            return
          }
          if (result.status !== 'ok') {
            finish(() => empty(key, true))
            onDeniedRef.current()
            return
          }
          finish(() => ({ key, profiles: result.profiles, lastSuccess: Date.now(), failed: false, revoked: false, closed: false }))
        },
        () => finish((prev) => ({ ...prev, profiles: null, failed: true, closed: false })),
      )
  }, [source, conferenceId, userId, key, eligible])

  useEffect(() => {
    loadRef.current = load
  }, [load])

  const active = watchers > 0
  const hasResults = current.profiles !== null

  // Load when a directory page is open and access is (re)confirmed.
  useEffect(() => {
    if (active && eligible) load()
  }, [active, eligible, load])

  // After the viewer's own consent or published profile changes.
  const firstVersion = useRef(ownVersion)
  useEffect(() => {
    // Only a change of version triggers this refresh.
    if (ownVersion !== firstVersion.current && (active || hasResults)) loadRef.current()
    firstVersion.current = ownVersion
  }, [ownVersion, active, hasResults])

  // Periodic refresh while open; on return to the tab after the interval; on reconnect.
  useEffect(() => {
    if (!active || !eligible) return
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') loadRef.current()
    }, DIRECTORY_REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState !== 'hidden') loadRef.current()
    }
    const onOnline = () => loadRef.current()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [active, eligible])

  const watch = useCallback(() => {
    setWatchers((n) => n + 1)
    // Entering a directory page always refreshes (overlapping requests are merged).
    loadRef.current()
    return () => setWatchers((n) => n - 1)
  }, [])

  const lookup = useCallback(
    async (profileId: string): Promise<DirectoryLookup> => {
      if (!userId || !eligible) return { status: 'denied' }
      const stillCurrent = () => identity.current.key === key && identity.current.eligible
      try {
        const result = await source().getDirectoryProfile(conferenceId, profileId, viewerRef.current)
        // Pages call this from their own effects, which run before this provider's.
        if (!stillCurrent()) return { status: 'denied' }
        if (result.status === 'closed') {
          setState({ ...empty(key), closed: true })
          return { status: 'denied' }
        }
        if (result.status !== 'ok') {
          setState(empty(key, true))
          onDeniedRef.current()
          return { status: 'denied' }
        }
        return result.profile ? { status: 'ok', profile: result.profile } : { status: 'unavailable' }
      } catch {
        return { status: 'error' }
      }
    },
    [source, conferenceId, userId, key, eligible],
  )

  const status: DirectoryStatus = !userId
    ? 'guest'
    : eligibility === 'checking'
      ? 'checking'
      : eligibility === 'uncertain'
        ? 'error'
        : eligibility === 'ineligible' || current.revoked
          ? current.revoked
            ? 'revoked'
            : 'ineligible'
          : current.closed
            ? 'closed'
            : current.profiles
              ? 'ready'
              : current.failed
                ? 'error'
                : 'checking'

  // When the access check itself failed (for example while offline), Retry checks access again.
  const refresh = useCallback(() => {
    if (eligibility === 'uncertain') onDeniedRef.current()
    else load()
  }, [eligibility, load])

  const value = useMemo<DirectoryValue>(
    () => ({
      status,
      profiles: status === 'ready' ? (current.profiles ?? []) : [],
      refreshing,
      lastUpdated: current.lastSuccess ? new Date(current.lastSuccess) : null,
      refresh,
      watch,
      lookup,
    }),
    [status, current.profiles, current.lastSuccess, refreshing, refresh, watch, lookup],
  )

  return <DirectoryContext.Provider value={value}>{children}</DirectoryContext.Provider>
}
