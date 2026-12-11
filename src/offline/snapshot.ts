import type { ConferenceConfig } from '../conference/types'
import type { ConferenceContent } from '../data/types'
import { OFFLINE_MAX_AGE_MS, OFFLINE_MAX_BYTES, OFFLINE_SNAPSHOT_FORMAT } from './policy'

/**
 * A versioned, conference-scoped copy of approved public conference content.
 * Built only from published content loaded without a user session, with
 * every image and file URL removed (signed Storage URLs are never stored).
 * Contains no personal, account, agenda, directory or administrative data.
 */
export interface OfflineSnapshot {
  format: typeof OFFLINE_SNAPSHOT_FORMAT
  /** prototype or live: snapshots never cross modes. */
  mode: string
  conferenceId: string
  slug: string
  /** ISO time of the successful retrieval this snapshot was built from. */
  savedAt: string
  conference: ConferenceConfig
  content: ConferenceContent
}

/** Removes every URL that could be a signed Storage link or depends on one. */
function withoutFileUrls(conference: ConferenceConfig, content: ConferenceContent): { conference: ConferenceConfig; content: ConferenceContent } {
  const isHttp = (url: string | null) => (url && /^https?:\/\//i.test(url) && !/\/storage\/v1\//.test(url) && !/[?&]token=/.test(url) ? url : null)
  return {
    conference: { ...conference, branding: { ...conference.branding, logoUrl: null } },
    content: {
      ...content,
      speakers: content.speakers.map((s) => ({ ...s, photoUrl: null })),
      sponsors: content.sponsors.map((s) => ({ ...s, logoUrl: null })),
      // Uploaded documents need a fresh signed link; external links stay.
      resources: content.resources.map((r) => ({ ...r, url: r.kind === 'document' ? null : isHttp(r.url) })),
    },
  }
}

export function buildSnapshot(mode: string, conference: ConferenceConfig, content: ConferenceContent, savedAt: Date): OfflineSnapshot {
  if (content.conferenceId !== conference.id) throw new Error('Content belongs to another conference')
  const clean = withoutFileUrls(conference, content)
  return {
    format: OFFLINE_SNAPSHOT_FORMAT,
    mode,
    conferenceId: conference.id,
    slug: conference.slug,
    savedAt: savedAt.toISOString(),
    conference: clean.conference,
    content: clean.content,
  }
}

export function snapshotSize(snapshot: OfflineSnapshot): number {
  return new TextEncoder().encode(JSON.stringify(snapshot)).length
}

export function isWithinSizeLimit(snapshot: OfflineSnapshot): boolean {
  return snapshotSize(snapshot) <= OFFLINE_MAX_BYTES
}

export function isExpired(snapshot: Pick<OfflineSnapshot, 'savedAt'>, now: Date): boolean {
  const saved = Date.parse(snapshot.savedAt)
  return !Number.isFinite(saved) || now.getTime() - saved > OFFLINE_MAX_AGE_MS || saved - now.getTime() > 5 * 60 * 1000
}

// ------------------------------------------------------------------ validation

type Check = (value: unknown) => boolean
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str: Check = (v) => typeof v === 'string'
const strOrNull: Check = (v) => v === null || typeof v === 'string'
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v)
const numOrNull: Check = (v) => v === null || num(v)
const bool: Check = (v) => typeof v === 'boolean'
const oneOf = (...values: string[]): Check => (v) => typeof v === 'string' && values.includes(v)
const iso: Check = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v))
const isoOrNull: Check = (v) => v === null || iso(v)

function shape(fields: Record<string, Check>, optional: Record<string, Check> = {}): Check {
  return (value) =>
    isObj(value) &&
    Object.entries(fields).every(([k, check]) => check(value[k])) &&
    Object.entries(optional).every(([k, check]) => value[k] === undefined || check(value[k]))
}
const list = (item: Check): Check => (v) => Array.isArray(v) && v.every(item)

const conferenceCheck = shape(
  {
    id: str,
    slug: str,
    name: str,
    shortName: str,
    year: num,
    location: str,
    startDate: strOrNull,
    endDate: strOrNull,
    timeZone: str,
    branding: shape({ primaryColor: str, secondaryColor: str, accentColor: str, subtleColor: str, backgroundColor: str, logoUrl: (v) => v === null }),
    registrationUrl: strOrNull,
    organizerContact: (v) => v === null || shape({ name: strOrNull, email: strOrNull, phone: strOrNull, websiteUrl: strOrNull })(v),
    evaluationUrl: strOrNull,
    welcomeMessage: strOrNull,
    isPlaceholderContent: bool,
  },
  { registrationLinks: list(shape({ label: str, url: str })) },
)

const contentChecks: Record<string, Check> = {
  days: list(shape({ id: str, conferenceId: str, date: str, title: strOrNull, order: num })),
  sessionTypes: list(shape({ id: str, label: str, order: num })),
  tracks: list(shape({ id: str, conferenceId: str, name: str, order: num })),
  venues: list(
    shape({
      id: str, conferenceId: str, name: str, description: strOrNull, address: strOrNull, city: strOrNull, region: strOrNull,
      postalCode: strOrNull, country: strOrNull, latitude: numOrNull, longitude: numOrNull, mapUrl: strOrNull,
      accessibilityNotes: strOrNull, parkingNotes: strOrNull, isIllustrative: bool, order: num,
    }),
  ),
  rooms: list(shape({ id: str, venueId: str, name: str, description: strOrNull, accessibilityNotes: strOrNull, order: num })),
  speakers: list(
    shape(
      { id: str, conferenceId: str, name: str, title: strOrNull, organization: strOrNull, bio: strOrNull, photoUrl: (v) => v === null, websiteUrl: strOrNull, linkedinUrl: strOrNull, featured: bool },
      { firstName: str, lastName: str },
    ),
  ),
  sessions: list(
    shape({
      id: str, conferenceId: str, dayId: str, title: str, description: strOrNull, typeId: str, trackId: strOrNull, roomId: strOrNull,
      startsAt: iso, endsAt: iso, notice: strOrNull, scheduleStatus: oneOf('scheduled', 'rescheduled', 'canceled'), featured: bool,
    }),
  ),
  sessionSpeakers: list(shape({ sessionId: str, speakerId: str, order: num })),
  announcements: list(
    shape({ id: str, conferenceId: str, title: str, body: str, priority: oneOf('information', 'update', 'urgent'), publishedAt: iso, expiresAt: isoOrNull }),
  ),
  resources: list(
    shape({ id: str, conferenceId: str, title: str, description: strOrNull, status: oneOf('coming-soon', 'available'), kind: oneOf('link', 'document', 'evaluation', 'other'), url: strOrNull, order: num }),
  ),
  sponsors: list(
    shape({ id: str, conferenceId: str, name: str, tier: strOrNull, description: strOrNull, logoUrl: (v) => v === null, websiteUrl: strOrNull, isPlaceholder: bool, order: num }),
  ),
  information: list(shape({ id: str, conferenceId: str, title: str, body: str, isPending: bool, order: num }, { category: strOrNull })),
}

/**
 * Restores a stored snapshot only when it is complete, internally consistent
 * and belongs to the expected conference and mode. Anything else is rejected
 * (and should be removed by the caller).
 */
export function validateSnapshot(raw: unknown, expected: { slug: string; mode: string; conferenceId?: string }): OfflineSnapshot | null {
  if (!isObj(raw) || raw.format !== OFFLINE_SNAPSHOT_FORMAT || raw.mode !== expected.mode) return null
  if (!str(raw.conferenceId) || raw.slug !== expected.slug || !iso(raw.savedAt)) return null
  if (expected.conferenceId && raw.conferenceId !== expected.conferenceId) return null
  if (!conferenceCheck(raw.conference) || !isObj(raw.content)) return null
  const conference = raw.conference as unknown as ConferenceConfig
  const content = raw.content
  if (conference.id !== raw.conferenceId || conference.slug !== raw.slug) return null
  if (content.conferenceId !== raw.conferenceId || !bool(content.isSample) || !strOrNull(content.welcomeMessage)) return null
  if (!Object.entries(contentChecks).every(([key, check]) => check(content[key]))) return null
  const c = content as unknown as ConferenceContent
  // No cross-conference records.
  const scoped = [c.days, c.tracks, c.venues, c.speakers, c.sessions, c.announcements, c.resources, c.sponsors, c.information]
  if (!scoped.every((items) => items.every((item) => item.conferenceId === raw.conferenceId))) return null
  // Relationships resolve within the snapshot.
  const ids = (items: ReadonlyArray<{ id: string }>) => new Set(items.map((i) => i.id))
  const days = ids(c.days)
  const types = ids(c.sessionTypes)
  const tracks = ids(c.tracks)
  const venues = ids(c.venues)
  const rooms = ids(c.rooms)
  const sessions = ids(c.sessions)
  const speakers = ids(c.speakers)
  if (!c.rooms.every((r) => venues.has(r.venueId))) return null
  if (!c.sessions.every((s) => days.has(s.dayId) && types.has(s.typeId) && (s.trackId === null || tracks.has(s.trackId)) && (s.roomId === null || rooms.has(s.roomId)))) return null
  if (!c.sessionSpeakers.every((l) => sessions.has(l.sessionId) && speakers.has(l.speakerId))) return null
  return raw as unknown as OfflineSnapshot
}
