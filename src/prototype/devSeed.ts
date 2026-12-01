/**
 * Generates supabase/seeds/development.sql from the fictional prototype
 * dataset, so the database seed and the hosted prototype share one source.
 * DEVELOPMENT ONLY. Never run the output against production.
 *
 * Regenerate: UPDATE_DEV_SEED=1 npx vitest run src/prototype/devSeed.test.ts
 */
import { sessionTypes } from '../data/sessionTypes'
import type { SessionTypeId } from '../data/types'
import { oes2027SampleContent } from './oes2027Sample'

const NAMESPACE = '6f1c2b0e-8a1d-4c55-9e1a-2f6b7c3d9e01'

async function uuidV5(name: string): Promise<string> {
  const ns = NAMESPACE.replace(/-/g, '').match(/../g)!.map((h) => parseInt(h, 16))
  const bytes = new Uint8Array([...ns, ...new TextEncoder().encode(name)])
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', bytes)).slice(0, 16)
  hash[6] = (hash[6] & 0x0f) | 0x50
  hash[8] = (hash[8] & 0x3f) | 0x80
  const hex = [...hash].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** SQL expression computing the deterministic id in Postgres (uuid_generate_v5). */
interface Key {
  key: string
}
type Value = string | number | boolean | null | string[] | Key

function sql(value: Value): string {
  if (value === null) return 'null'
  if (typeof value === 'object' && !Array.isArray(value)) return `pg_temp.k('${value.key.replace(/'/g, "''")}')`
  if (typeof value === 'number') return String(value)
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (Array.isArray(value)) return `array[${value.map(sql).join(', ')}]::text[]`
  return `'${value.replace(/'/g, "''")}'`
}

function upsert(table: string, rows: Array<Record<string, Value>>, conflict = 'id'): string {
  if (rows.length === 0) return ''
  const columns = Object.keys(rows[0])
  const keys = conflict.split(',').map((c) => c.trim())
  const updates = columns.filter((c) => !keys.includes(c)).map((c) => `${c} = excluded.${c}`)
  return [
    `insert into public.${table} (${columns.join(', ')}) values`,
    rows.map((r) => `  (${columns.map((c) => sql(r[c])).join(', ')})`).join(',\n'),
    updates.length ? `on conflict (${conflict}) do update set ${updates.join(', ')};` : `on conflict (${conflict}) do nothing;`,
    '',
  ].join('\n')
}

const resourceKinds: Record<string, string> = {
  'res-program': 'document',
  'res-presentations': 'document',
  'res-evaluation': 'evaluation',
  'res-post': 'other',
}

const infoCategories: Record<string, string> = {
  'info-registration': 'registration',
  'info-parking': 'transportation',
  'info-accessibility': 'accessibility',
  'info-wifi': 'wifi',
  'info-outdoor': 'outdoor_activities',
  'info-support': 'support',
}

export async function buildDevelopmentSeed(): Promise<string> {
  const id = async (key: string): Promise<Key> => ({ key })
  const c = oes2027SampleContent

  const devOrg = await id('org:conferenceapp-dev')
  const isoOrg = await id('org:isolation-test')
  const oes = await id('conf:oes2027')
  const iso = await id('conf:isolation-test-2027')
  const draftConf = await id('conf:draft-sample-2028')
  const archivedConf = await id('conf:archived-sample-2025')

  const typeIds = new Map<SessionTypeId, Key>()
  for (const t of sessionTypes) typeIds.set(t.id, await id(`oes2027:type:${t.id}`))
  const ref = async (prefix: string, key: string) => id(`oes2027:${prefix}:${key}`)
  const keynoteSpeakers = new Set(
    c.sessionSpeakers.filter((ss) => c.sessions.find((s) => s.id === ss.sessionId)?.typeId === 'keynote').map((ss) => ss.speakerId),
  )

  const parts: string[] = [
    '-- =============================================================================',
    '-- DEVELOPMENT SEED (fictional). Generated from src/prototype by devSeed.ts.',
    '-- Apply ONLY to the development project (njrhqkhmeipbuqptesyx). Never to production.',
    '-- Idempotent: fixed UUIDs with upserts. Contains no real people, emails or registrants.',
    '-- The demonstration conference dates and content are illustrative, not official.',
    '-- =============================================================================',
    'begin;',
    '',
    '-- k(key): deterministic UUID v5 for a readable fixture key (requires uuid-ossp).',
    "create function pg_temp.k(key text) returns uuid language sql immutable as",
    `  $$ select extensions.uuid_generate_v5('${NAMESPACE}'::uuid, key) $$;`,
    '',
    '-- Organizations',
    upsert('organizations', [
      { id: devOrg, name: 'ConferenceApp Development (fictional)', slug: 'conferenceapp-dev', status: 'active' },
      { id: isoOrg, name: 'Isolation Test Organization (fictional)', slug: 'isolation-test-org', status: 'active' },
    ]),
    '-- Demonstration conference (illustrative dates; official dates are not yet announced)',
    upsert('conferences', [
      {
        id: oes, organization_id: devOrg, slug: 'oes2027', name: 'Outdoor Economy Summit 2027',
        short_name: 'Outdoor Economy Summit', year: 2027,
        description: 'Fictional demonstration conference for development and testing. Dates, sessions, people and organizations are illustrative and do not represent confirmed Outdoor Economy Summit information.',
        location: 'Arcata, California', time_zone: 'America/Los_Angeles',
        start_date: c.days[0].date, end_date: c.days[c.days.length - 1].date,
        logo_url: null, primary_color: '#173C34', secondary_color: '#286052', accent_color: '#D5A052',
        subtle_color: '#DCE9DF', background_color: '#F7F8F4', welcome_message: c.welcomeMessage,
        registration_url: null, contact_name: null, contact_email: null, evaluation_url: null, status: 'published',
      },
    ]),
  ]

  parts.push('-- Days', upsert('conference_days', await Promise.all(c.days.map(async (d) => ({
    id: await ref('day', d.id), conference_id: oes, date: d.date, day_number: d.order,
    title: d.title, description: null, status: 'published',
  })))))

  parts.push('-- Session types', upsert('session_types', sessionTypes.map((t, i) => ({
    id: typeIds.get(t.id)!, conference_id: oes, name: t.label, description: null, display_order: i + 1, status: 'published',
  }))))

  parts.push('-- Tracks', upsert('tracks', await Promise.all(c.tracks.map(async (t) => ({
    id: await ref('track', t.id), conference_id: oes, name: t.name, description: null, color: null,
    display_order: t.order, status: 'published',
  })))))

  parts.push('-- Venues (illustrative; no addresses or coordinates)', upsert('venues', await Promise.all(c.venues.map(async (v) => ({
    id: await ref('venue', v.id), conference_id: oes, name: v.name,
    description: `${v.description ?? ''} Illustrative location; confirmed venue information will be provided later.`.trim(),
    status: 'published', display_order: v.order,
  })))))

  parts.push('-- Rooms', upsert('rooms', await Promise.all(c.rooms.map(async (r) => ({
    id: await ref('room', r.id), conference_id: oes, venue_id: await ref('venue', r.venueId), name: r.name,
    status: 'published', display_order: r.order,
  })))))

  parts.push('-- Speakers (fictional)', upsert('speakers', [
    ...(await Promise.all(c.speakers.map(async (s) => {
      const [first, ...rest] = s.name.split(' ')
      return {
        id: await ref('speaker', s.id), conference_id: oes, first_name: first, last_name: rest.join(' '),
        professional_title: s.title, organization: s.organization, biography: s.bio,
        featured: keynoteSpeakers.has(s.id), status: 'published',
      }
    }))),
    {
      id: await ref('speaker', 'draft-fixture'), conference_id: oes, first_name: 'Unpublished', last_name: 'Speaker Fixture',
      professional_title: 'Draft record for authorization tests', organization: null, biography: null, featured: false, status: 'draft',
    },
  ]))

  parts.push('-- Sessions', upsert('sessions', [
    ...(await Promise.all(c.sessions.map(async (s, i) => ({
      id: await ref('session', s.id), conference_id: oes, day_id: await ref('day', s.dayId), type_id: typeIds.get(s.typeId)!,
      track_id: s.trackId ? await ref('track', s.trackId) : null, room_id: s.roomId ? await ref('room', s.roomId) : null,
      title: s.title, description: s.description, start_at: s.startsAt, end_at: s.endsAt, notice: s.notice,
      status: 'published', schedule_status: 'scheduled', featured: s.typeId === 'keynote', display_order: i + 1,
    })))),
    {
      id: await ref('session', 'draft-fixture'), conference_id: oes, day_id: await ref('day', 'd1'), type_id: typeIds.get('workshop')!,
      track_id: null, room_id: null, title: 'Unpublished Session Fixture', description: 'Draft record for authorization tests.',
      start_at: '2027-10-05T16:00:00-07:00', end_at: '2027-10-05T17:00:00-07:00', notice: null,
      status: 'draft', schedule_status: 'scheduled', featured: false, display_order: 999,
    },
  ]))

  parts.push('-- Session speakers', upsert('session_speakers', [
    ...(await Promise.all(c.sessionSpeakers.map(async (ss) => ({
      conference_id: oes, session_id: await ref('session', ss.sessionId), speaker_id: await ref('speaker', ss.speakerId), display_order: ss.order,
    })))),
    { conference_id: oes, session_id: await ref('session', 'draft-fixture'), speaker_id: await ref('speaker', 'draft-fixture'), display_order: 0 },
  ], 'session_id, speaker_id'))

  parts.push('-- Announcements (fictional, plus draft/scheduled/expired fixtures)', upsert('announcements', [
    ...(await Promise.all(c.announcements.map(async (a) => ({
      id: await ref('announcement', a.id), conference_id: oes, title: a.title, message: a.body, priority: a.priority,
      status: 'published', published_at: a.publishedAt, expires_at: a.expiresAt,
    })))),
    {
      id: await ref('announcement', 'draft-fixture'), conference_id: oes, title: 'Draft Announcement Fixture',
      message: 'Unpublished announcement used by authorization tests.', priority: 'information', status: 'draft', published_at: null, expires_at: null,
    },
    {
      id: await ref('announcement', 'expired-fixture'), conference_id: oes, title: 'Expired Announcement Fixture',
      message: 'Expired announcement used by visibility tests.', priority: 'update', status: 'published',
      published_at: '2026-01-05T09:00:00-08:00', expires_at: '2026-01-06T09:00:00-08:00',
    },
  ]))

  parts.push('-- Resources (coming soon; no links or files)', upsert('resources', await Promise.all(c.resources.map(async (r) => ({
    id: await ref('resource', r.id), conference_id: oes, title: r.title, description: r.description,
    kind: resourceKinds[r.id] ?? 'other', url: null, storage_path: null, status: 'published',
    availability_status: 'coming_soon', display_order: r.order,
  })))))

  parts.push('-- Sponsors (fictional placeholders)', upsert('sponsors', await Promise.all(c.sponsors.map(async (s) => ({
    id: await ref('sponsor', s.id), conference_id: oes, name: s.name, tier: s.tier, description: s.description,
    logo_url: null, website_url: null, display_order: s.order, status: 'published',
  })))))

  parts.push('-- Conference information (pending placeholders)', upsert('information_items', await Promise.all(c.information.map(async (item) => ({
    id: await ref('info', item.id), conference_id: oes, title: item.title, category: infoCategories[item.id] ?? null,
    content: item.body, is_pending: item.isPending, display_order: item.order, status: 'published',
  })))))

  // Isolation and status fixtures (second organization)
  const isoDay = await id('iso:day:1')
  const isoType = await id('iso:type:presentation')
  const isoVenue = await id('iso:venue:1')
  const isoRoom = await id('iso:room:1')
  const isoSpeaker = await id('iso:speaker:1')
  const isoSession = await id('iso:session:1')
  const arcDay = await id('archived:day:1')
  const arcType = await id('archived:type:1')
  const arcSession = await id('archived:session:1')
  const draftType = await id('draft:type:1')

  parts.push(
    '-- Isolation and status fixtures (fictional; second organization)',
    upsert('conferences', [
      {
        id: iso, organization_id: isoOrg, slug: 'isolation-test-2027', name: 'Isolation Test Conference 2027',
        short_name: 'Isolation Test', year: 2027, description: 'Fictional conference for cross-conference authorization tests.',
        location: 'Example City', time_zone: 'America/New_York', start_date: '2027-06-01', end_date: '2027-06-02', status: 'published',
      },
      {
        id: draftConf, organization_id: isoOrg, slug: 'draft-sample-2028', name: 'Draft Sample Conference 2028',
        short_name: 'Draft Sample', year: 2028, description: 'Fictional unpublished conference fixture.',
        location: null, time_zone: 'Europe/London', start_date: null, end_date: null, status: 'draft',
      },
      {
        id: archivedConf, organization_id: isoOrg, slug: 'archived-sample-2025', name: 'Archived Sample Conference 2025',
        short_name: 'Archived Sample', year: 2025, description: 'Fictional archived conference fixture.',
        location: null, time_zone: 'America/Chicago', start_date: '2025-05-01', end_date: '2025-05-01', status: 'archived',
      },
    ]),
    upsert('conference_days', [
      { id: isoDay, conference_id: iso, date: '2027-06-01', day_number: 1, title: 'Isolation Day', status: 'published' },
      { id: arcDay, conference_id: archivedConf, date: '2025-05-01', day_number: 1, title: 'Archived Day', status: 'published' },
    ]),
    upsert('session_types', [
      { id: isoType, conference_id: iso, name: 'Presentation', display_order: 1, status: 'published' },
      { id: arcType, conference_id: archivedConf, name: 'Presentation', display_order: 1, status: 'published' },
      { id: draftType, conference_id: draftConf, name: 'Workshop', display_order: 1, status: 'published' },
    ]),
    upsert('venues', [{ id: isoVenue, conference_id: iso, name: 'Isolation Test Venue', status: 'published', display_order: 1 }]),
    upsert('rooms', [{ id: isoRoom, conference_id: iso, venue_id: isoVenue, name: 'Isolation Room', status: 'published', display_order: 1 }]),
    upsert('speakers', [{ id: isoSpeaker, conference_id: iso, first_name: 'Isolation', last_name: 'Speaker', status: 'published', featured: false }]),
    upsert('sessions', [
      {
        id: isoSession, conference_id: iso, day_id: isoDay, type_id: isoType, room_id: isoRoom, title: 'Isolation Test Session',
        start_at: '2027-06-01T10:00:00-04:00', end_at: '2027-06-01T11:00:00-04:00', status: 'published',
      },
      {
        id: arcSession, conference_id: archivedConf, day_id: arcDay, type_id: arcType, room_id: null, title: 'Archived Session Fixture',
        start_at: '2025-05-01T10:00:00-05:00', end_at: '2025-05-01T11:00:00-05:00', status: 'published',
      },
    ]),
    upsert('session_speakers', [{ conference_id: iso, session_id: isoSession, speaker_id: isoSpeaker, display_order: 0 }], 'session_id, speaker_id'),
    "select 'development seed applied' as result,",
    '  (select count(*) from public.sessions) as sessions,',
    '  (select count(*) from public.conferences) as conferences;',
    'commit;',
    '',
  )

  return parts.filter((p) => p !== '').join('\n')
}

/** Stable identifiers for tests and documentation. */
export const devSeedKeys = {
  oesConference: 'conf:oes2027',
  isolationConference: 'conf:isolation-test-2027',
  draftConference: 'conf:draft-sample-2028',
  archivedConference: 'conf:archived-sample-2025',
}
export { uuidV5 as devSeedUuid }
