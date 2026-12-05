import { useEffect, useState } from 'react'
import { appMode, sampleDataNotice } from '../config/appMode'
import { loadLiveConference } from '../data/supabaseDataSource'
import { getSupabaseClient } from '../lib/supabase'
import { getConferenceBySlug } from './conferenceRepository'
import type { ConferenceConfig } from './types'

export type ConferenceLookup =
  | { status: 'loading' }
  | { status: 'found'; conference: ConferenceConfig }
  | { status: 'not-found' }
  | { status: 'error'; retry: () => void }

/**
 * Prototype mode resolves the local mock configuration synchronously; live
 * mode loads the published conference by slug from Supabase.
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
    loadLiveConference(client, slug, sampleDataNotice)
      .then((conference) => {
        if (active) setLive({ slug, result: conference ? { status: 'found', conference } : { status: 'not-found' } })
      })
      .catch(() => {
        if (active) setLive({ slug, result: { status: 'error', retry: () => setAttempt((n) => n + 1) } })
      })
    return () => {
      active = false
    }
  }, [isLive, slug, attempt])

  if (!isLive) {
    const conference = getConferenceBySlug(slug)
    return conference ? { status: 'found', conference } : { status: 'not-found' }
  }
  if (!slug) return { status: 'not-found' }
  return live && live.slug === slug ? live.result : { status: 'loading' }
}
