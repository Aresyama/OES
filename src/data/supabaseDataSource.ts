import type { ConferenceConfig } from '../conference/types'
import { assetPath, signAssetPaths } from '../lib/assetUrls'
import type { TypedSupabaseClient } from '../lib/supabase'
import type { ConferenceDataSource } from './dataSource'
import {
  toAnnouncement,
  toConferenceConfig,
  toDay,
  toDirectoryProfile,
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
  /** The request never reached the server (no connection); only then may saved offline content be used. */
  readonly network: boolean
  constructor(table: string, network = false) {
    super(`Could not load ${table}`)
    this.name = 'LiveDataError'
    this.table = table
    this.network = network
  }
}

/** supabase-js reports a failed fetch (no response at all) with status 0. */
const isNetworkFailure = (result: { status?: number }) => result.status === 0

/** True when an error means the device could not reach the service, as opposed to a refusal or a server error. */
export function isConnectivityError(error: unknown): boolean {
  return error instanceof LiveDataError ? error.network : error instanceof TypeError
}

function rows<T>(table: string, result: { data: T[] | null; error: unknown; status?: number }): T[] {
  if (result.error) throw new LiveDataError(table, isNetworkFailure(result))
  return result.data ?? []
}

const RESOURCE_COLUMNS = 'id, conference_id, title, description, kind, url, asset_id, status, availability_status, display_order, created_at, updated_at'

/** A successful response established that the conference is not (or no longer) publicly available. */
export class ConferenceUnavailableError extends Error {
  constructor() {
    super('Conference is not publicly available')
    this.name = 'ConferenceUnavailableError'
  }
}

const PUBLISHED = 'published'

/**
 * The approved directory columns. Account ids, photo URLs and timestamps are
 * never requested (account ids are also not readable by clients).
 */
export const DIRECTORY_COLUMNS =
  'attendee_profile_id, conference_id, first_name, last_name, organization, professional_title, biography, interests, website_url, linkedin_url, public_email, speaker_id'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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
  options: { signAssets?: boolean } = {},
): Promise<ConferenceConfig | null> {
  const { data, error, status } = await client
    .from('conferences')
    .select('*')
    .eq('slug', slug.toLowerCase())
    .eq('status', PUBLISHED)
    .maybeSingle()
  if (error) throw new LiveDataError('conferences', isNetworkFailure({ status }))
  if (!data) return null
  const config = toConferenceConfig(data, isSample)
  if (data.logo_asset_id && options.signAssets !== false) {
    const path = assetPath(data.id, data.logo_asset_id)
    const url = (await signAssetPaths(client, [path])).get(path)
    if (url) return { ...config, branding: { ...config.branding, logoUrl: url } }
  }
  return config
}

/**
 * Read-only public content from Supabase, mapped to the frontend domain
 * models. Every query requests published rows explicitly (administrators'
 * policies also return drafts), announcements are limited to their
 * publication window, and relationships are restricted to published records.
 * Any failed request rejects the whole load, so a partial snapshot is never
 * presented as complete, and nothing is ever replaced with local sample
 * content. Directory reads use only the consented attendee_directory projection.
 */
export function createSupabaseDataSource(
  client: TypedSupabaseClient,
  isSample: boolean,
  now: () => Date = () => new Date(),
  options: { signAssets?: boolean } = {},
): ConferenceDataSource {
  /** True while the organizers keep the directory open; read fresh with every directory load. */
  const directoryAvailability = async (conferenceId: string): Promise<boolean> => {
    const { data, error } = await client.from('conferences').select('directory_open').eq('id', conferenceId).maybeSingle()
    if (error) throw new LiveDataError('conferences')
    return data?.directory_open === true
  }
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
      if (conference.error) throw new LiveDataError('conferences', isNetworkFailure(conference))
      if (!conference.data) throw new ConferenceUnavailableError()
      const speakerRows = rows('speakers', speakers)
      const sponsorRows = rows('sponsors', sponsors)
      const resourceRows = rows('resources', resources)
      // Uploaded files are delivered through short-lived signed URLs; a file
      // that cannot be signed is simply left out.
      const path = (assetId: string | null) => (assetId ? assetPath(conferenceId, assetId) : null)
      const signed = options.signAssets === false ? new Map<string, string>() : await signAssetPaths(
        client,
        [...speakerRows.map((r) => path(r.photo_asset_id)), ...sponsorRows.map((r) => path(r.logo_asset_id)), ...resourceRows.map((r) => path(r.asset_id))].filter(
          (p): p is string => p !== null,
        ),
      )
      const signedUrl = (assetId: string | null) => (assetId ? (signed.get(assetPath(conferenceId, assetId)) ?? null) : undefined)
      return restrictToPublishedGraph({
        conferenceId,
        isSample,
        welcomeMessage: conference.data.welcome_message,
        days: rows('conference_days', days).map(toDay),
        sessionTypes: rows('session_types', types).map(toSessionType),
        tracks: rows('tracks', tracks).map(toTrack),
        venues: rows('venues', venues).map((v) => toVenue(v, isSample)),
        rooms: rows('rooms', rooms).map(toRoom),
        speakers: speakerRows.map((r) => ({ ...toSpeaker(r), photoUrl: signedUrl(r.photo_asset_id) ?? r.photo_url })),
        sessions: rows('sessions', sessions).map(toSession),
        sessionSpeakers: rows('session_speakers', links).map(toSessionSpeaker),
        announcements: rows('announcements', announcements).map(toAnnouncement),
        resources: resourceRows.map((r) => ({ ...toResource(r), url: signedUrl(r.asset_id) ?? r.url })),
        sponsors: sponsorRows.map((s) => ({ ...toSponsor(s, isSample), logoUrl: signedUrl(s.logo_asset_id) ?? s.logo_url })),
        information: rows('information_items', info).map(toInformationItem),
      })
    },
    async listDirectory(conferenceId, viewer) {
      if (viewer.kind !== 'attendee') return { status: 'requires-verified-attendee' }
      // Eligibility is re-confirmed with every load: Row Level Security returns
      // no rows (not an error) to a viewer whose access was revoked, which must
      // not be presented as an empty directory.
      const [membership, listing, availability] = await Promise.all([
        client.rpc('verify_conference_membership', { p_conference_id: conferenceId }),
        client.from('attendee_directory').select(DIRECTORY_COLUMNS).eq('conference_id', conferenceId),
        directoryAvailability(conferenceId),
      ])
      if (membership.error) throw new LiveDataError('conference_memberships')
      if (membership.data !== 'verified') return { status: 'requires-verified-attendee' }
      // Closed directories return no rows (RLS); say so instead of showing an empty directory.
      if (!availability) return { status: 'closed' }
      return { status: 'ok', profiles: rows('attendee_directory', listing).map(toDirectoryProfile) }
    },
    async getDirectoryProfile(conferenceId, profileId, viewer) {
      if (viewer.kind !== 'attendee') return { status: 'requires-verified-attendee' }
      if (!UUID.test(profileId)) return { status: 'ok', profile: null }
      const [membership, listing, availability] = await Promise.all([
        client.rpc('verify_conference_membership', { p_conference_id: conferenceId }),
        client
          .from('attendee_directory')
          .select(DIRECTORY_COLUMNS)
          .eq('conference_id', conferenceId)
          .eq('attendee_profile_id', profileId)
          .maybeSingle(),
        directoryAvailability(conferenceId),
      ])
      if (membership.error) throw new LiveDataError('conference_memberships')
      if (membership.data !== 'verified') return { status: 'requires-verified-attendee' }
      if (!availability) return { status: 'closed' }
      if (listing.error) throw new LiveDataError('attendee_directory')
      return { status: 'ok', profile: listing.data ? toDirectoryProfile(listing.data) : null }
    },
  }
}
