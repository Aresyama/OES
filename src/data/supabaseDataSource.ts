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
  toSpeaker,
  toSponsor,
  toTrack,
  toVenue,
} from './liveMappers'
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

/**
 * Resolves a conference by slug. Returns null when the conference does not
 * exist or is not visible to the caller (Row Level Security).
 */
export async function loadLiveConference(
  client: TypedSupabaseClient,
  slug: string,
  isSample: boolean,
): Promise<ConferenceConfig | null> {
  const { data, error } = await client.from('conferences').select('*').eq('slug', slug.toLowerCase()).maybeSingle()
  if (error) throw new LiveDataError('conferences')
  return data ? toConferenceConfig(data, isSample) : null
}

/**
 * Read-only public content from Supabase, mapped to the frontend domain
 * models. Row Level Security decides what is visible; failures are reported,
 * never replaced with local sample content. The directory is connected in
 * Phase 008.
 */
export function createSupabaseDataSource(client: TypedSupabaseClient, isSample: boolean): ConferenceDataSource {
  return {
    async loadContent(conferenceId): Promise<ConferenceContent> {
      const [conference, days, types, tracks, venues, rooms, speakers, sessions, links, announcements, resources, sponsors, info] =
        await Promise.all([
          client.from('conferences').select('welcome_message').eq('id', conferenceId).maybeSingle(),
          client.from('conference_days').select('*').eq('conference_id', conferenceId).order('day_number'),
          client.from('session_types').select('id, name').eq('conference_id', conferenceId),
          client.from('tracks').select('*').eq('conference_id', conferenceId).order('display_order'),
          client.from('venues').select('*').eq('conference_id', conferenceId).order('display_order'),
          client.from('rooms').select('*').eq('conference_id', conferenceId).order('display_order'),
          client.from('speakers').select('*').eq('conference_id', conferenceId).order('last_name'),
          client.from('sessions').select('*').eq('conference_id', conferenceId).order('start_at'),
          client.from('session_speakers').select('*').eq('conference_id', conferenceId),
          client.from('announcements').select('*').eq('conference_id', conferenceId).order('published_at', { ascending: false }),
          client.from('resources').select(RESOURCE_COLUMNS).eq('conference_id', conferenceId).order('display_order'),
          client.from('sponsors').select('*').eq('conference_id', conferenceId).order('display_order'),
          client.from('information_items').select('*').eq('conference_id', conferenceId).order('display_order'),
        ])
      if (conference.error) throw new LiveDataError('conferences')
      const typeNames = new Map(rows('session_types', types).map((t) => [t.id, t.name]))
      return {
        conferenceId,
        isSample,
        welcomeMessage: conference.data?.welcome_message ?? null,
        days: rows('conference_days', days).map(toDay),
        tracks: rows('tracks', tracks).map(toTrack),
        venues: rows('venues', venues).map((v) => toVenue(v, isSample)),
        rooms: rows('rooms', rooms).map(toRoom),
        speakers: rows('speakers', speakers).map(toSpeaker),
        sessions: rows('sessions', sessions).map((s) => toSession(s, typeNames)),
        sessionSpeakers: rows('session_speakers', links).map(toSessionSpeaker),
        announcements: rows('announcements', announcements).map(toAnnouncement),
        resources: rows('resources', resources).map(toResource),
        sponsors: rows('sponsors', sponsors).map((s) => toSponsor(s, isSample)),
        information: rows('information_items', info).map(toInformationItem),
      }
    },
    async listDirectory() {
      // Directory integration is Phase 008; live mode never shows simulated attendees.
      return { status: 'requires-verified-attendee' }
    },
  }
}
