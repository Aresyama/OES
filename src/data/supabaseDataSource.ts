import type { ConferenceConfig } from '../conference/types'
import type { TypedSupabaseClient } from '../lib/supabase'
import type { ConferenceDataSource } from './dataSource'
import {
  toAnnouncement,
  toConferenceConfig,
  toDay,
  toInformationItem,
  toResource,
  toRoom,
  toSession,
  toSessionSpeaker,
  toSessionType,
  toSpeaker,
  toSponsor,
  toTrack,
  toVenue,
} from './liveMappers'
import { restrictToPublishedGraph } from './publicContent'
import type { ConferenceContent } from './types'

export class LiveDataError extends Error {
  readonly table: string
  constructor(table: string) {
    super(`Could not load ${table}`)
    this.name = 'LiveDataError'
    this.table = table
  }
}

function rows<T>(table: string, result: { data: T[] | null; error: unknown }): T[] {
  if (result.error) throw new LiveDataError(table)
  return result.data ?? []
}

const RESOURCE_COLUMNS = 'id, conference_id, title, description, kind, url, status, availability_status, display_order, created_at, updated_at'

/** A successful response established that the conference is not (or no longer) publicly available. */
export class ConferenceUnavailableError extends Error {
  constructor() {
    super('Conference is not publicly available')
    this.name = 'ConferenceUnavailableError'
  }
}

const PUBLISHED = 'published'

/**
 * Resolves a published conference by slug. Returns null when it does not
 * exist, is not published or is not visible to the caller. Administrators can
 * read draft conferences through Row Level Security, so the status filter is
 * explicit: the attendee interface shows public content only.
 */
export async function loadLiveConference(
  client: TypedSupabaseClient,
  slug: string,
  isSample: boolean,
): Promise<ConferenceConfig | null> {
  const { data, error } = await client
    .from('conferences')
    .select('*')
    .eq('slug', slug.toLowerCase())
    .eq('status', PUBLISHED)
    .maybeSingle()
  if (error) throw new LiveDataError('conferences')
  return data ? toConferenceConfig(data, isSample) : null
}

/**
 * Read-only public content from Supabase, mapped to the frontend domain
 * models. Every query requests published rows explicitly (administrators'
 * policies also return drafts), announcements are limited to their
 * publication window, and relationships are restricted to published records.
 * Any failed request rejects the whole load, so a partial snapshot is never
 * presented as complete, and nothing is ever replaced with local sample
 * content. The directory is connected in Phase 008.
 */
export function createSupabaseDataSource(
  client: TypedSupabaseClient,
  isSample: boolean,
  now: () => Date = () => new Date(),
): ConferenceDataSource {
  return {
    async loadContent(conferenceId): Promise<ConferenceContent> {
      const at = now().toISOString()
      const [conference, days, types, tracks, venues, rooms, speakers, sessions, links, announcements, resources, sponsors, info] =
        await Promise.all([
          client.from('conferences').select('welcome_message').eq('id', conferenceId).eq('status', PUBLISHED).maybeSingle(),
          client.from('conference_days').select('*').eq('conference_id', conferenceId).eq('status', PUBLISHED).order('day_number'),
          client
            .from('session_types')
            .select('id, name, display_order')
            .eq('conference_id', conferenceId)
            .eq('status', PUBLISHED)
            .order('display_order'),
          client.from('tracks').select('*').eq('conference_id', conferenceId).eq('status', PUBLISHED).order('display_order'),
          client.from('venues').select('*').eq('conference_id', conferenceId).eq('status', PUBLISHED).order('display_order'),
          client.from('rooms').select('*').eq('conference_id', conferenceId).eq('status', PUBLISHED).order('display_order'),
          client.from('speakers').select('*').eq('conference_id', conferenceId).eq('status', PUBLISHED).order('last_name'),
          client.from('sessions').select('*').eq('conference_id', conferenceId).eq('status', PUBLISHED).order('start_at'),
          client.from('session_speakers').select('*').eq('conference_id', conferenceId),
          client
            .from('announcements')
            .select('*')
            .eq('conference_id', conferenceId)
            .eq('status', PUBLISHED)
            .lte('published_at', at)
            .or(`expires_at.is.null,expires_at.gt."${at}"`)
            .order('published_at', { ascending: false }),
          client
            .from('resources')
            .select(RESOURCE_COLUMNS)
            .eq('conference_id', conferenceId)
            .eq('status', PUBLISHED)
            .order('display_order'),
          client.from('sponsors').select('*').eq('conference_id', conferenceId).eq('status', PUBLISHED).order('display_order'),
          client
            .from('information_items')
            .select('*')
            .eq('conference_id', conferenceId)
            .eq('status', PUBLISHED)
            .order('display_order'),
        ])
      if (conference.error) throw new LiveDataError('conferences')
      if (!conference.data) throw new ConferenceUnavailableError()
      return restrictToPublishedGraph({
        conferenceId,
        isSample,
        welcomeMessage: conference.data.welcome_message,
        days: rows('conference_days', days).map(toDay),
        sessionTypes: rows('session_types', types).map(toSessionType),
        tracks: rows('tracks', tracks).map(toTrack),
        venues: rows('venues', venues).map((v) => toVenue(v, isSample)),
        rooms: rows('rooms', rooms).map(toRoom),
        speakers: rows('speakers', speakers).map(toSpeaker),
        sessions: rows('sessions', sessions).map(toSession),
        sessionSpeakers: rows('session_speakers', links).map(toSessionSpeaker),
        announcements: rows('announcements', announcements).map(toAnnouncement),
        resources: rows('resources', resources).map(toResource),
        sponsors: rows('sponsors', sponsors).map((s) => toSponsor(s, isSample)),
        information: rows('information_items', info).map(toInformationItem),
      })
    },
    async listDirectory() {
      // Directory integration is Phase 008; live mode never shows simulated attendees.
      return { status: 'requires-verified-attendee' }
    },
  }
}
