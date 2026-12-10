import { appMode, sampleDataNotice } from '../config/appMode'
import { getConferenceBySlug } from '../conference/conferenceRepository'
import type { ConferenceConfig } from '../conference/types'
import { prototypeDataSource } from '../data/dataSource'
import { ConferenceUnavailableError, createSupabaseDataSource, LiveDataError, loadLiveConference } from '../data/supabaseDataSource'
import type { ConferenceContent } from '../data/types'
import { getPublicSupabaseClient } from '../lib/supabase'

export type PublicLoadResult = { status: 'ok'; conference: ConferenceConfig; content: ConferenceContent } | { status: 'unavailable' }

/**
 * Retrieves the content for an offline snapshot in a public-only context: in
 * live mode through a client without any user session (anonymous role), so
 * Row Level Security returns published rows only whoever is signed in, and
 * without signing file URLs. Any failed request rejects the whole load.
 */
export async function loadPublicContent(slug: string): Promise<PublicLoadResult> {
  if (appMode !== 'live') {
    const conference = getConferenceBySlug(slug)
    if (!conference) return { status: 'unavailable' }
    return { status: 'ok', conference, content: await prototypeDataSource.loadContent(conference.id) }
  }
  const client = getPublicSupabaseClient()
  if (!client) throw new LiveDataError('configuration')
  const conference = await loadLiveConference(client, slug, sampleDataNotice, { signAssets: false })
  if (!conference) return { status: 'unavailable' }
  try {
    const content = await createSupabaseDataSource(client, sampleDataNotice, undefined, { signAssets: false }).loadContent(conference.id)
    return { status: 'ok', conference, content }
  } catch (error) {
    if (error instanceof ConferenceUnavailableError) return { status: 'unavailable' }
    throw error
  }
}
