import type { ConferenceBranding, ConferenceConfig, HexColor } from '../conference/types'
import type { Tables } from '../types/database.generated'
import { sessionTypes } from './sessionTypes'
import type {
  Announcement,
  AnnouncementPriority,
  ConferenceDay,
  ConferenceInformationItem,
  Resource,
  Room,
  Session,
  SessionSpeaker,
  SessionTypeId,
  Speaker,
  Sponsor,
  Track,
  Venue,
} from './types'

/**
 * Explicit mapping from generated database rows (snake_case, database shape)
 * to the frontend domain models in ./types. Components never see rows.
 */

const defaultBranding: ConferenceBranding = {
  primaryColor: '#173C34',
  secondaryColor: '#286052',
  accentColor: '#D5A052',
  subtleColor: '#DCE9DF',
  backgroundColor: '#F7F8F4',
  logoUrl: null,
}

const hex = (value: string | null, fallback: HexColor): HexColor => (value && /^#[0-9a-fA-F]{6}$/.test(value) ? (value as HexColor) : fallback)

export function toConferenceConfig(row: Tables<'conferences'>, isSample: boolean): ConferenceConfig {
  const hasContact = Boolean(row.contact_name || row.contact_email)
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortName: row.short_name,
    year: row.year ?? (row.start_date ? Number(row.start_date.slice(0, 4)) : new Date().getFullYear()),
    location: row.location ?? '',
    startDate: row.start_date,
    endDate: row.end_date,
    timeZone: row.time_zone,
    branding: {
      primaryColor: hex(row.primary_color, defaultBranding.primaryColor),
      secondaryColor: hex(row.secondary_color, defaultBranding.secondaryColor),
      accentColor: hex(row.accent_color, defaultBranding.accentColor),
      subtleColor: hex(row.subtle_color, defaultBranding.subtleColor),
      backgroundColor: hex(row.background_color, defaultBranding.backgroundColor),
      logoUrl: row.logo_url,
    },
    registrationUrl: row.registration_url,
    organizerContact: hasContact ? { name: row.contact_name, email: row.contact_email, phone: null, websiteUrl: null } : null,
    welcomeMessage: row.welcome_message,
    isPlaceholderContent: isSample,
  }
}

const typeIdsByLabel = new Map(sessionTypes.map((t) => [t.label.toLowerCase(), t.id]))

/**
 * Session types are conference-specific in the database. Known names map to
 * the prototype's type ids (and labels); unknown names keep a slug id, which
 * the label lookup displays as-is. Full type handling is Phase 006.
 */
export function toSessionTypeId(name: string): SessionTypeId {
  return (typeIdsByLabel.get(name.trim().toLowerCase()) ??
    name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')) as SessionTypeId
}

export const toDay = (r: Tables<'conference_days'>): ConferenceDay => ({
  id: r.id,
  conferenceId: r.conference_id,
  date: r.date,
  title: r.title,
  order: r.day_number,
})

export const toTrack = (r: Tables<'tracks'>): Track => ({ id: r.id, conferenceId: r.conference_id, name: r.name, order: r.display_order })

export const toVenue = (r: Tables<'venues'>, isSample: boolean): Venue => ({
  id: r.id,
  conferenceId: r.conference_id,
  name: r.name,
  description: r.description,
  isIllustrative: isSample,
  order: r.display_order,
})

export const toRoom = (r: Tables<'rooms'>): Room => ({ id: r.id, venueId: r.venue_id, name: r.name, order: r.display_order })

export const toSpeaker = (r: Tables<'speakers'>): Speaker => ({
  id: r.id,
  conferenceId: r.conference_id,
  name: `${r.first_name} ${r.last_name}`.trim(),
  title: r.professional_title,
  organization: r.organization,
  bio: r.biography,
  photoUrl: r.photo_url,
})

export function toSession(r: Tables<'sessions'>, typeNames: ReadonlyMap<string, string>): Session {
  return {
    id: r.id,
    conferenceId: r.conference_id,
    dayId: r.day_id,
    title: r.title,
    description: r.description ?? r.short_description,
    typeId: toSessionTypeId(typeNames.get(r.type_id) ?? 'Session'),
    trackId: r.track_id,
    roomId: r.room_id,
    startsAt: r.start_at,
    endsAt: r.end_at,
    notice: r.notice,
  }
}

export const toSessionSpeaker = (r: Tables<'session_speakers'>): SessionSpeaker => ({
  sessionId: r.session_id,
  speakerId: r.speaker_id,
  order: r.display_order,
})

const priorities: readonly AnnouncementPriority[] = ['information', 'update', 'urgent']

export const toAnnouncement = (r: Tables<'announcements'>): Announcement => ({
  id: r.id,
  conferenceId: r.conference_id,
  title: r.title,
  body: r.message,
  priority: priorities.includes(r.priority as AnnouncementPriority) ? (r.priority as AnnouncementPriority) : 'information',
  // Row Level Security returns only published announcements, which always have a publication time.
  publishedAt: r.published_at ?? r.created_at,
  expiresAt: r.expires_at,
})

/** Resources as the public column subset (storage_path is never readable by clients). */
export type PublicResourceRow = Omit<Tables<'resources'>, 'storage_path'>

export const toResource = (r: PublicResourceRow): Resource => ({
  id: r.id,
  conferenceId: r.conference_id,
  title: r.title,
  description: r.description,
  status: r.availability_status === 'available' ? 'available' : 'coming-soon',
  kind: r.kind === 'document' ? 'file' : 'link',
  url: r.url,
  order: r.display_order,
})

export const toSponsor = (r: Tables<'sponsors'>, isSample: boolean): Sponsor => ({
  id: r.id,
  conferenceId: r.conference_id,
  name: r.name,
  tier: r.tier,
  description: r.description,
  logoUrl: r.logo_url,
  websiteUrl: r.website_url,
  isPlaceholder: isSample,
  order: r.display_order,
})

export const toInformationItem = (r: Tables<'information_items'>): ConferenceInformationItem => ({
  id: r.id,
  conferenceId: r.conference_id,
  title: r.title,
  body: r.content,
  isPending: r.is_pending,
  order: r.display_order,
})
