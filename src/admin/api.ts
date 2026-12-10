import type { SupabaseClient } from '@supabase/supabase-js'
import type { TypedSupabaseClient } from '../lib/supabase'
import type { Json, Tables } from '../types/database.generated'

/**
 * Administrative data-access boundary. Uses the signed-in administrator's own
 * session (Row Level Security requires the conference assignment and MFA);
 * coupled changes go through narrowly scoped database functions. Nothing here
 * is cached outside component memory, and nothing is shared with the attendee
 * content source.
 */

export type ConferenceRow = Tables<'conferences'>
export type DayRow = Tables<'conference_days'>
export type SessionTypeRow = Tables<'session_types'>
export type TrackRow = Tables<'tracks'>
export type VenueRow = Tables<'venues'>
export type RoomRow = Tables<'rooms'>
export type SpeakerRow = Tables<'speakers'>
export type SessionRow = Tables<'sessions'>
export type SessionSpeakerRow = Tables<'session_speakers'>
export type AnnouncementRow = Tables<'announcements'>
export type ResourceRow = Omit<Tables<'resources'>, 'storage_path'>
export type SponsorRow = Tables<'sponsors'>
export type InformationRow = Tables<'information_items'>
export type AuditRow = Tables<'audit_log'>
export type RegistrantRow = Tables<'conference_registrants'>
export type SourceRow = Tables<'registration_sources'>
export type BatchRow = Tables<'registration_import_batches'>
export type AssetRow = Tables<'conference_assets'>

/** Tables managed through the generic record editor. */
export type ManagedTable =
  | 'conference_days'
  | 'session_types'
  | 'tracks'
  | 'venues'
  | 'rooms'
  | 'speakers'
  | 'announcements'
  | 'resources'
  | 'sponsors'
  | 'information_items'

export interface ProgramData {
  days: DayRow[]
  types: SessionTypeRow[]
  tracks: TrackRow[]
  venues: VenueRow[]
  rooms: RoomRow[]
  speakers: SpeakerRow[]
  sessions: SessionRow[]
  links: SessionSpeakerRow[]
}

export const RESOURCE_COLUMNS =
  'id, conference_id, title, description, kind, url, asset_id, status, availability_status, display_order, created_at, updated_at'

/** Throws the database error (classified by the caller) or returns data. */
export function must<T>(result: { data: T | null; error: unknown; status?: number }): T {
  if (result.error) {
    // Keep the HTTP status so server outages are told apart from rejected requests.
    if (typeof result.error === 'object' && result.status && !('status' in result.error)) Object.assign(result.error, { status: result.status })
    throw result.error
  }
  return result.data as T
}

type Untyped = SupabaseClient

/** Generated types mark every function argument as required text; these database functions accept SQL NULL. */
const nullable = <T>(value: T | null) => value as T

export interface SaveResult<T> {
  status: 'saved' | 'conflict'
  row: T | null
}

export function createAdminApi(client: TypedSupabaseClient) {
  const db = client as unknown as Untyped

  return {
    client,

    async listAssignments(userId: string) {
      return must(
        await client
          .from('conference_admins')
          .select('conference_id, conferences(id, organization_id, slug, name, short_name, status, start_date, end_date)')
          .eq('user_id', userId),
      )
    },

    /** Organizations in which the account holds conference-creation authority (readable only for oneself). */
    async listCreatorOrganizations(userId: string): Promise<string[]> {
      const rows = must(await client.from('conference_creators').select('organization_id').eq('user_id', userId))
      return rows.map((r) => r.organization_id)
    },

    /** Creates a new draft conference from a source conference in one trusted transaction (idempotent per key). */
    async createNextConference(args: CreateNextConferenceInput): Promise<CreateNextConferenceResult> {
      return must(
        await client.rpc('create_next_conference', {
          p_source_conference_id: args.sourceConferenceId,
          p_idempotency_key: args.idempotencyKey,
          p_name: args.name,
          p_short_name: args.shortName,
          p_slug: args.slug,
          p_start_date: args.startDate,
          p_end_date: args.endDate,
          p_time_zone: args.timeZone,
          p_options: args.options as unknown as Json,
        }),
      ) as unknown as CreateNextConferenceResult
    },

    /** Configuration available to copy from a source conference (counts for the preview). */
    async loadReusableConfiguration(conferenceId: string) {
      const [conference, types, tracks, venues, rooms, info] = await Promise.all([
        client
          .from('conferences')
          .select('id, name, time_zone, primary_color, secondary_color, accent_color, subtle_color, background_color')
          .eq('id', conferenceId)
          .single(),
        client.from('session_types').select('id', { count: 'exact', head: true }).eq('conference_id', conferenceId),
        client.from('tracks').select('id', { count: 'exact', head: true }).eq('conference_id', conferenceId),
        client.from('venues').select('id', { count: 'exact', head: true }).eq('conference_id', conferenceId),
        client.from('rooms').select('id', { count: 'exact', head: true }).eq('conference_id', conferenceId),
        client.from('information_items').select('id', { count: 'exact', head: true }).eq('conference_id', conferenceId),
      ])
      const count = (r: { count: number | null; error: unknown }) => {
        if (r.error) throw r.error
        return r.count ?? 0
      }
      const row = must(conference)
      return {
        conference: row,
        counts: { session_types: count(types), tracks: count(tracks), venues: count(venues), rooms: count(rooms), information_items: count(info) },
      }
    },

    /** Any status: administrators read their own draft, published and archived conferences. */
    async loadConferenceBySlug(slug: string): Promise<ConferenceRow | null> {
      return must(await client.from('conferences').select('*').eq('slug', slug.toLowerCase()).maybeSingle())
    },

    async updateConference(id: string, expectedUpdatedAt: string, values: Partial<ConferenceRow>): Promise<SaveResult<ConferenceRow>> {
      const rows = must(
        await db.from('conferences').update(values).eq('id', id).eq('updated_at', expectedUpdatedAt).select('*'),
      ) as ConferenceRow[]
      return rows.length ? { status: 'saved', row: rows[0] } : { status: 'conflict', row: null }
    },

    async loadProgram(conferenceId: string): Promise<ProgramData> {
      const [days, types, tracks, venues, rooms, speakers, sessions, links] = await Promise.all([
        client.from('conference_days').select('*').eq('conference_id', conferenceId).order('day_number'),
        client.from('session_types').select('*').eq('conference_id', conferenceId).order('display_order'),
        client.from('tracks').select('*').eq('conference_id', conferenceId).order('display_order'),
        client.from('venues').select('*').eq('conference_id', conferenceId).order('display_order'),
        client.from('rooms').select('*').eq('conference_id', conferenceId).order('display_order'),
        client.from('speakers').select('*').eq('conference_id', conferenceId).order('last_name'),
        client.from('sessions').select('*').eq('conference_id', conferenceId).order('start_at'),
        client.from('session_speakers').select('*').eq('conference_id', conferenceId).order('display_order'),
      ])
      return {
        days: must(days),
        types: must(types),
        tracks: must(tracks),
        venues: must(venues),
        rooms: must(rooms),
        speakers: must(speakers),
        sessions: must(sessions),
        links: must(links),
      }
    },

    async listRows<T>(table: ManagedTable, conferenceId: string, order: string): Promise<T[]> {
      const columns = table === 'resources' ? RESOURCE_COLUMNS : '*'
      return must(await db.from(table).select(columns).eq('conference_id', conferenceId).order(order)) as T[]
    },

    async insertRow<T>(table: ManagedTable, values: Record<string, unknown>): Promise<T> {
      const columns = table === 'resources' ? RESOURCE_COLUMNS : '*'
      return must(await db.from(table).insert(values).select(columns).single()) as T
    },

    /** Optimistic concurrency: only updates the version the organizer was editing. */
    async updateRow<T>(table: ManagedTable, id: string, expectedUpdatedAt: string, values: Record<string, unknown>): Promise<SaveResult<T>> {
      const columns = table === 'resources' ? RESOURCE_COLUMNS : '*'
      const rows = must(await db.from(table).update(values).eq('id', id).eq('updated_at', expectedUpdatedAt).select(columns)) as T[]
      return rows.length ? { status: 'saved', row: rows[0] } : { status: 'conflict', row: null }
    },

    async deleteRow(table: ManagedTable | 'sessions', id: string): Promise<void> {
      must(await db.from(table).delete().eq('id', id).select('id'))
    },

    async saveSession(args: {
      conferenceId: string
      sessionId: string | null
      expectedUpdatedAt: string | null
      session: Record<string, unknown>
      speakers: Array<{ speaker_id: string; optional_role: string | null }>
    }): Promise<SessionRow> {
      return must(
        await client.rpc('admin_save_session', {
          p_conference_id: args.conferenceId,
          p_session_id: nullable(args.sessionId),
          p_expected_updated_at: nullable(args.expectedUpdatedAt),
          p_session: args.session as Json,
          p_speakers: args.speakers as Json,
        }),
      ) as SessionRow
    },

    async updateSessionStatus(id: string, expectedUpdatedAt: string, values: Partial<Pick<SessionRow, 'status' | 'schedule_status'>>) {
      const rows = must(
        await client.from('sessions').update(values).eq('id', id).eq('updated_at', expectedUpdatedAt).select('*'),
      )
      return rows.length ? ({ status: 'saved', row: rows[0] } as const) : ({ status: 'conflict', row: null } as const)
    },

    async listAssets(conferenceId: string): Promise<AssetListItem[]> {
      return must(await client.rpc('admin_list_assets', { p_conference_id: conferenceId })) as unknown as AssetListItem[]
    },

    /** Deletes the stored object (allowed by policy only when unused), then the record. */
    async removeAsset(conferenceId: string, assetId: string): Promise<void> {
      const path = `${conferenceId}/${assetId}`
      const { error } = await client.storage.from('conference-assets').remove([path])
      if (error) throw error
      must(await client.rpc('admin_forget_asset', { p_asset_id: assetId }))
    },

    async listAnnouncements(conferenceId: string): Promise<AnnouncementRow[]> {
      return must(
        await client.from('announcements').select('*').eq('conference_id', conferenceId).order('created_at', { ascending: false }),
      )
    },

    async listAudit(conferenceId: string, limit = 200): Promise<AuditRow[]> {
      return must(
        await client
          .from('audit_log')
          .select('*')
          .eq('conference_id', conferenceId)
          .order('occurred_at', { ascending: false })
          .limit(limit),
      )
    },

    /** Exact count, or null when it cannot be retrieved (shown as Unavailable, never as zero). */
    async count(table: 'conference_registrants' | 'conference_memberships' | 'sessions', conferenceId: string, filters: Record<string, string>) {
      let query = db.from(table).select('id', { count: 'exact', head: true }).eq('conference_id', conferenceId)
      for (const [column, value] of Object.entries(filters)) query = query.eq(column, value)
      const { count, error } = await query
      return error || count === null || count === undefined ? null : count
    },

    async listRegistrants(conferenceId: string) {
      const [registrants, memberships, observations, sources] = await Promise.all([
        client.from('conference_registrants').select('*').eq('conference_id', conferenceId).order('normalized_email'),
        client.from('conference_memberships').select('registrant_id, status, verified_at').eq('conference_id', conferenceId),
        client
          .from('registration_source_observations')
          .select('registrant_id, source_id, last_status, last_meaning, last_seen_at')
          .eq('conference_id', conferenceId),
        client.from('registration_sources').select('*').eq('conference_id', conferenceId).order('name'),
      ])
      return {
        registrants: must(registrants),
        memberships: must(memberships),
        observations: must(observations),
        sources: must(sources),
      }
    },

    async listSources(conferenceId: string): Promise<SourceRow[]> {
      return must(await client.from('registration_sources').select('*').eq('conference_id', conferenceId).order('name'))
    },

    async createSource(conferenceId: string, name: string, statusMappings: Record<string, string>): Promise<SourceRow> {
      return must(
        await client
          .from('registration_sources')
          .insert({ conference_id: conferenceId, name, status_mappings: statusMappings })
          .select('*')
          .single(),
      )
    },

    async updateSource(id: string, expectedUpdatedAt: string, values: { name?: string; status_mappings?: Record<string, string> }) {
      const rows = must(
        await client.from('registration_sources').update(values).eq('id', id).eq('updated_at', expectedUpdatedAt).select('*'),
      )
      return rows.length ? ({ status: 'saved', row: rows[0] } as const) : ({ status: 'conflict', row: null } as const)
    },

    async listBatches(conferenceId: string): Promise<BatchRow[]> {
      return must(
        await client
          .from('registration_import_batches')
          .select('*')
          .eq('conference_id', conferenceId)
          .order('completed_at', { ascending: false }),
      )
    },

    async previewImport(conferenceId: string, sourceId: string, rows: ImportRowInput[], options: ImportOptions) {
      return must(
        await client.rpc('admin_preview_registration_import', {
          p_conference_id: conferenceId,
          p_source_id: sourceId,
          p_rows: rows as unknown as Json,
          p_options: options as unknown as Json,
        }),
      ) as unknown as ImportPreviewResponse
    },

    async commitImport(args: {
      conferenceId: string
      sourceId: string
      rows: ImportRowInput[]
      options: ImportOptions
      token: string
      idempotencyKey: string
      fileLabel: string | null
      excludedRows: number[]
      approvedRevocations: number[]
      approvedReinstatements: number[]
    }) {
      return must(
        await client.rpc('admin_commit_registration_import', {
          p_conference_id: args.conferenceId,
          p_source_id: args.sourceId,
          p_rows: args.rows as unknown as Json,
          p_options: args.options as unknown as Json,
          p_token: args.token,
          p_idempotency_key: args.idempotencyKey,
          p_file_label: nullable(args.fileLabel),
          p_excluded_rows: args.excludedRows,
          p_approved_revocations: args.approvedRevocations,
          p_approved_reinstatements: args.approvedReinstatements,
        }),
      ) as unknown as ImportCommitResponse
    },

    async addRegistrant(conferenceId: string, email: string, fullName: string | null): Promise<RegistrantRow> {
      return must(await client.rpc('admin_add_registrant', { p_conference_id: conferenceId, p_email: email, p_full_name: nullable(fullName) }))
    },

    async updateRegistrant(id: string, expectedUpdatedAt: string, email: string, fullName: string | null): Promise<RegistrantRow> {
      return must(
        await client.rpc('admin_update_registrant', {
          p_registrant_id: id,
          p_expected_updated_at: expectedUpdatedAt,
          p_email: email,
          p_full_name: nullable(fullName),
        }),
      )
    },

    async setRegistrantAccess(id: string, expectedUpdatedAt: string, action: 'revoke' | 'reinstate', reason: string | null) {
      return must(
        await client.rpc('admin_set_registrant_access', {
          p_registrant_id: id,
          p_expected_updated_at: expectedUpdatedAt,
          p_action: action,
          p_reason: nullable(reason),
        }),
      ) as unknown as { registration_status: string; membership: 'none' | 'active' | 'revoked'; account_email_matches: boolean | null }
    },

    /** Current speaker-account links (registration name and email only; never account ids or attendee data). */
    async listSpeakerLinks(conferenceId: string): Promise<SpeakerLink[]> {
      return (must(await client.rpc('admin_list_speaker_links', { p_conference_id: conferenceId })) as unknown as SpeakerLink[]) ?? []
    },
    /** Verified, currently eligible attendees matching a name or email search (at least two characters). */
    async findSpeakerLinkCandidates(conferenceId: string, search: string): Promise<SpeakerLinkCandidate[]> {
      return (must(await client.rpc('admin_find_speaker_link_candidates', { p_conference_id: conferenceId, p_search: search })) as unknown as SpeakerLinkCandidate[]) ?? []
    },
    async linkSpeaker(conferenceId: string, speakerId: string, registrantId: string): Promise<void> {
      must(await client.rpc('admin_link_speaker', { p_conference_id: conferenceId, p_speaker_id: speakerId, p_registrant_id: registrantId }))
    },
    async unlinkSpeaker(conferenceId: string, speakerId: string, linkedAt: string): Promise<void> {
      must(await client.rpc('admin_unlink_speaker', { p_conference_id: conferenceId, p_speaker_id: speakerId, p_linked_at: linkedAt }))
    },
  }
}

export interface SpeakerLink {
  speaker_id: string
  linked_at: string
  registrant_id: string | null
  name: string | null
  email: string | null
  /** The linked account is currently an eligible attendee. */
  eligible: boolean
}

export interface SpeakerLinkCandidate {
  registrant_id: string
  name: string | null
  email: string
  /** Already linked to this speaker id (one link per account). */
  linked_speaker_id: string | null
}

export type AdminApi = ReturnType<typeof createAdminApi>

export interface ReuseOptions {
  brand_colors: boolean
  session_types: boolean
  tracks: boolean
  venues: boolean
  rooms: boolean
  information: boolean
}

export interface CreateNextConferenceInput {
  sourceConferenceId: string
  idempotencyKey: string
  name: string
  shortName: string
  slug: string
  startDate: string
  endDate: string
  timeZone: string
  options: ReuseOptions
}

export interface CreateNextConferenceResult {
  conference_id: string
  slug: string
  replayed: boolean
  counts: { days: number; session_types: number; tracks: number; venues: number; rooms: number; information_items: number }
}

export interface AssetListItem {
  id: string
  kind: string
  storage_path: string
  mime_type: string
  byte_size: number
  width: number | null
  height: number | null
  label: string
  status: string
  created_at: string
  in_use: boolean
  stored: boolean
  /** Trusted server check: unchecked, passed, failed or legacy_unverified (finalized before Phase 014). */
  validation_status?: string
  validation_error?: string | null
  validated_at?: string | null
}

export interface ImportRowInput {
  row: number
  email: string
  full_name: string | null
  status: string | null
  registered_at: string | null
}

export interface ImportOptions {
  assume_eligible: boolean
  use_registered_at: boolean
}

export type ImportAction =
  | 'new'
  | 'update'
  | 'unchanged'
  | 'duplicate'
  | 'invalid'
  | 'excluded'
  | 'review'
  | 'revoke'
  | 'reinstate'
  | 'ignored'

export interface ImportPreviewRow {
  row: number
  action: ImportAction
  reason: string | null
  meaning: string | null
  primary: boolean
  existing: boolean
}

export interface ImportPreviewResponse {
  token: string
  rows: ImportPreviewRow[]
}

export interface ImportCommitResponse {
  batch_id: string
  completed_at: string
  rows_read: number
  counts: Record<string, number>
  replayed: boolean
}
