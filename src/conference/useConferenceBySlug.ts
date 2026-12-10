import { useEffect, useState } from 'react'
import { appMode, sampleDataNotice } from '../config/appMode'
import { isConnectivityError, loadLiveConference } from '../data/supabaseDataSource'
import { getSupabaseClient } from '../lib/supabase'
import type { OfflineSnapshot } from '../offline/snapshot'
import { readSavedSnapshot, removeSavedSnapshot } from '../offline/store'
import { getConferenceBySlug } from './conferenceRepository'
import type { ConferenceConfig } from './types'

export type ConferenceLookup =
  | { status: 'loading' }
  /** `offline`: the service could not be reached; information saved on this device is used. */
  | { status: 'found'; conference: ConferenceConfig; offline: OfflineSnapshot | null }
  | { status: 'not-found' }
  /** `offlineCopy` explains why no saved information can be shown when the device is offline. */
  | { status: 'error'; retry: () => void; offlineCopy: 'none' | 'expired' | null }

/** While saved information is shown, try to reach the service this often. */
export const OFFLINE_RETRY_MS = 30_000

/**
 * Prototype mode resolves the local mock configuration synchronously; live
 * mode loads the published conference by slug from Supabase. When the
 * service cannot be reached (a network failure, never a refusal or a "not
 * published" answer), a usable saved offline copy is used instead and the
 * lookup keeps retrying. A successful "not found" removes the saved copy.
 */
export function useConferenceBySlug(slug: string | undefined): ConferenceLookup {
  const [live, setLive] = useState<{ slug: string; result: ConferenceLookup } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const isLive = appMode === 'live'

  useEffect(() => {
    if (!isLive || !slug) return
    const client = getSupabaseClient()
    if (!client) return
    let active = true
    const retry = () => setAttempt((n) => n + 1)
    loadLiveConference(client, slug, sampleDataNotice)
      .then(async (conference) => {
        if (conference) {
          if (active) setLive({ slug, result: { status: 'found', conference, offline: null } })
          return
        }
        await removeSavedSnapshot(slug.toLowerCase())
        if (active) setLive({ slug, result: { status: 'not-found' } })
      })
      .catch(async (error: unknown) => {
        const unreachable = isConnectivityError(error) || (typeof navigator !== 'undefined' && navigator.onLine === false)
        const saved = unreachable ? await readSavedSnapshot(slug.toLowerCase(), new Date()) : null
        if (!active) return
        if (saved?.status === 'usable') {
          setLive({ slug, result: { status: 'found', conference: saved.snapshot.conference, offline: saved.snapshot } })
          return
        }
        // Keep showing saved information already in use during this visit.
        setLive((prev) =>
          prev?.slug === slug && prev.result.status === 'found' && prev.result.offline && unreachable
            ? prev
            : { slug, result: { status: 'error', retry, offlineCopy: saved ? (saved.status === 'expired' ? 'expired' : 'none') : null } },
        )
      })
    return () => {
      active = false
    }
  }, [isLive, slug, attempt])

  // Reconnect: retry periodically and when the browser reports a connection.
  const usingSaved = live?.result.status === 'found' && live.result.offline !== null
  useEffect(() => {
    if (!usingSaved) return
    const retry = () => setAttempt((n) => n + 1)
    const timer = window.setInterval(retry, OFFLINE_RETRY_MS)
    window.addEventListener('online', retry)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', retry)
    }
  }, [usingSaved])

  if (!isLive) {
    const conference = getConferenceBySlug(slug)
    return conference ? { status: 'found', conference, offline: null } : { status: 'not-found' }
  }
  if (!slug) return { status: 'not-found' }
  return live && live.slug === slug ? live.result : { status: 'loading' }
}
