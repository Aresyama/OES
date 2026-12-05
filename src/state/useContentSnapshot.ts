import { useCallback, useEffect, useRef, useState } from 'react'
import type { ConferenceDataSource } from '../data/dataSource'
import { indexContent, type ContentIndex } from '../data/selectors'
import { ConferenceUnavailableError } from '../data/supabaseDataSource'

export const CONTENT_REFRESH_INTERVAL_MS = 60_000

export type SnapshotStatus = 'loading' | 'ready' | 'error' | 'unavailable'

export interface ContentSnapshot {
  status: SnapshotStatus
  /** The last valid public content, kept through transient failures. */
  index: ContentIndex | null
  /** Time of the last successful load. */
  lastUpdated: Date | null
  /** True when the most recent refresh failed and older content is shown. */
  stale: boolean
  refreshing: boolean
  refresh: () => void
}

interface Options {
  /** Stable getter for the active data source. */
  source: () => ConferenceDataSource
  conferenceId: string
  /** Identity of the current user; a change discards in-flight responses. */
  contextKey: string
  /** Interval, visibility and connectivity refreshes (live mode). */
  autoRefresh: boolean
  intervalMs?: number
}

interface State {
  conferenceId: string
  index: ContentIndex | null
  lastUpdated: Date | null
  stale: boolean
  error: boolean
  unavailable: boolean
}

const isVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden'

/**
 * Loads public conference content and keeps it current without disrupting
 * the page: background refreshes swap the snapshot in place (no loading
 * screen), never overlap, skip hidden tabs, and ignore responses that belong
 * to a previous conference or user context. A failed refresh keeps the last
 * valid snapshot and marks it stale; a successful response that shows the
 * conference is no longer public removes the content.
 */
export function useContentSnapshot({
  source,
  conferenceId,
  contextKey,
  autoRefresh,
  intervalMs = CONTENT_REFRESH_INTERVAL_MS,
}: Options): ContentSnapshot {
  const [state, setState] = useState<State | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const generation = useRef(0)
  const inFlight = useRef<number | null>(null)
  const lastSuccessAt = useRef(0)

  const load = useCallback(() => {
    const gen = generation.current
    if (inFlight.current === gen) return
    inFlight.current = gen
    setRefreshing(true)
    const done = () => {
      if (generation.current !== gen) return false
      inFlight.current = null
      setRefreshing(false)
      return true
    }
    Promise.resolve()
      .then(() => source().loadContent(conferenceId))
      .then(
        (content) => {
          if (!done()) return
          lastSuccessAt.current = Date.now()
          setState({ conferenceId, index: indexContent(content), lastUpdated: new Date(), stale: false, error: false, unavailable: false })
        },
        (error: unknown) => {
          if (!done()) return
          if (error instanceof ConferenceUnavailableError) {
            setState({ conferenceId, index: null, lastUpdated: new Date(), stale: false, error: false, unavailable: true })
            return
          }
          setState((prev) =>
            prev && prev.conferenceId === conferenceId && prev.index
              ? { ...prev, stale: true }
              : { conferenceId, index: null, lastUpdated: null, stale: false, error: true, unavailable: false },
          )
        },
      )
  }, [conferenceId, source])

  // New conference or user context: discard anything in flight and load again.
  useEffect(() => {
    generation.current += 1
    inFlight.current = null
    load()
  }, [load, contextKey])

  useEffect(() => {
    if (!autoRefresh) return
    const isStale = () => Date.now() - lastSuccessAt.current >= intervalMs
    const timer = window.setInterval(() => {
      if (isVisible()) load()
    }, intervalMs)
    const onVisibility = () => {
      if (isVisible() && isStale()) load()
    }
    const onOnline = () => load()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', onOnline)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', onOnline)
    }
  }, [autoRefresh, intervalMs, load])

  const current = state && state.conferenceId === conferenceId ? state : null
  const status: SnapshotStatus = !current
    ? 'loading'
    : current.unavailable
      ? 'unavailable'
      : current.index
        ? 'ready'
        : current.error
          ? 'error'
          : 'loading'

  return {
    status,
    index: current?.index ?? null,
    lastUpdated: current?.lastUpdated ?? null,
    stale: current?.stale ?? false,
    refreshing,
    refresh: load,
  }
}
