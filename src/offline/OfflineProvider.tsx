import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { appMode } from '../config/appMode'
import type { ConferenceConfig } from '../conference/types'
import { isConnectivityError } from '../data/supabaseDataSource'
import { OfflineContext, type OfflineSaveError, type OfflineSaveStatus, type OfflineValue } from './context'
import { OFFLINE_REFRESH_AFTER_MS } from './policy'
import { loadPublicContent } from './publicLoader'
import { buildSnapshot, isWithinSizeLimit, validateSnapshot } from './snapshot'
import { offlineStore, OfflineStorageUnavailableError, readSavedSnapshot, removeSavedSnapshot } from './store'

interface State {
  slug: string
  status: OfflineSaveStatus
  savedAt: Date | null
  error: OfflineSaveError | null
}

const isStorageError = (error: unknown) =>
  error instanceof OfflineStorageUnavailableError ||
  (error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'InvalidStateError' || error.name === 'UnknownError'))

/**
 * Saved public conference information for this device. Saving is explicit;
 * once saved, the copy is refreshed after successful online loads (at most
 * every few minutes) and removed when a successful response shows the
 * conference is no longer published. A failed or incomplete load never
 * replaces a usable copy.
 */
export function OfflineProvider({
  conference,
  liveLoadedAt,
  unavailable,
  children,
}: {
  conference: ConferenceConfig
  /** Time of the latest successful online content load. */
  liveLoadedAt: Date | null
  /** A successful response showed the conference is not publicly available. */
  unavailable: boolean
  children: ReactNode
}) {
  const { slug, id } = conference
  const [state, setState] = useState<State>({ slug, status: 'checking', savedAt: null, error: null })
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const current = state.slug === slug ? state : { slug, status: 'checking' as const, savedAt: null, error: null }

  useEffect(() => {
    let active = true
    void readSavedSnapshot(slug, new Date(), id).then((saved) => {
      if (!active) return
      setState({
        slug,
        status: !offlineStore().available() ? 'unsupported' : saved.status === 'usable' ? 'saved' : saved.status,
        savedAt: saved.status === 'usable' ? new Date(saved.snapshot.savedAt) : saved.status === 'expired' ? new Date(saved.savedAt) : null,
        error: null,
      })
    })
    return () => {
      active = false
    }
  }, [slug, id])

  const save = useCallback(async (): Promise<boolean> => {
    if (inFlight.current) return false
    inFlight.current = true
    setBusy(true)
    const fail = (error: OfflineSaveError) => setState((s) => (s.slug === slug ? { ...s, error } : s))
    try {
      const result = await loadPublicContent(slug)
      if (result.status === 'unavailable' || result.conference.id !== id) {
        await removeSavedSnapshot(slug)
        setState({ slug, status: 'none', savedAt: null, error: 'unavailable' })
        return false
      }
      const snapshot = buildSnapshot(appMode, result.conference, result.content, new Date())
      if (!isWithinSizeLimit(snapshot) || !validateSnapshot(JSON.parse(JSON.stringify(snapshot)), { slug, mode: appMode, conferenceId: id })) {
        fail('storage')
        return false
      }
      await offlineStore().put(snapshot)
      // Confirm only what was actually stored.
      const stored = await readSavedSnapshot(slug, new Date(), id)
      if (stored.status !== 'usable' || stored.snapshot.savedAt !== snapshot.savedAt) {
        fail('storage')
        return false
      }
      setState({ slug, status: 'saved', savedAt: new Date(snapshot.savedAt), error: null })
      return true
    } catch (error) {
      if (isStorageError(error)) {
        setState((s) => (s.slug === slug ? { ...s, status: s.status === 'saved' ? 'saved' : 'unsupported', error: 'storage' } : s))
      } else {
        fail(isConnectivityError(error) ? 'offline' : 'failed')
      }
      return false
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }, [slug, id])

  const remove = useCallback(async () => {
    await removeSavedSnapshot(slug)
    setState({ slug, status: 'none', savedAt: null, error: null })
  }, [slug])

  // Keep a saved copy current after successful online loads.
  const status = current.status
  const savedAtTime = current.savedAt?.getTime() ?? null
  useEffect(() => {
    if (!liveLoadedAt || (status !== 'saved' && status !== 'expired')) return
    if (status === 'saved' && savedAtTime !== null && liveLoadedAt.getTime() - savedAtTime < OFFLINE_REFRESH_AFTER_MS) return
    void Promise.resolve().then(save)
  }, [liveLoadedAt, status, savedAtTime, save])

  // A successful response confirmed the conference is no longer public: remove its saved copy.
  useEffect(() => {
    if (unavailable) void removeSavedSnapshot(slug)
  }, [unavailable, slug])

  const value = useMemo<OfflineValue>(
    () => ({ status: current.status, savedAt: current.savedAt, busy, error: current.error, save, remove }),
    [current.status, current.savedAt, current.error, busy, save, remove],
  )
  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>
}
