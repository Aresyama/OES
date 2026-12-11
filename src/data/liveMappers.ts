import type { ConferenceBranding, ConferenceConfig, HexColor } from '../conference/types'
import type { Tables } from '../types/database.generated'
import type {
  Announcement,
  AttendeeProfile,
  AnnouncementPriority,
  ConferenceDay,
  ConferenceInformationItem,
  Resource,
  ResourceKind,
  Room,
  ScheduleStatus,
  Session,
  SessionSpeaker,
  SessionType,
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
    registrationLinks: Array.isArray(row.registration_links)
      ? row.registration_links.flatMap((item) =>
          item && typeof item === 'object' && !Array.isArray(item) && typeof item.label === 'string' && typeof item.url === 'string' && /^https?:\/\//i.test(item.url)
            ? [{ label: item.label, url: item.url }]
            : [],
        )
      : [],
    organizerContact: hasContact ? { name: row.contact_name, email: row.contact_email, phone: null, websiteUrl: null } : null,
    evaluationUrl: row.evaluation_url,
    welcomeMessage: row.welcome_message,
    isPlaceholderContent: isSample,
  }
}

/** Session types are conference-configured: stable database id, configured label. */
export const toSessionType = (r: Pick<Tables<'session_types'>, 'id' | 'name' | 'display_order'>): SessionType => ({
  id: r.id,
  label: r.name,
  order: r.display_order,
})

const scheduleStatuses: readonly ScheduleStatus[] = ['scheduled', 'rescheduled', 'canceled']

export const toScheduleStatus = (value: string): ScheduleStatus =>
  scheduleStatuses.includes(value as ScheduleStatus) ? (value as ScheduleStatus) : 'scheduled'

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
  address: r.address,
  city: r.city,
  region: r.region,
  postalCode: r.postal_code,
  country: r.country,
  latitude: r.latitude,
  longitude: r.longitude,
  mapUrl: r.map_url,
  accessibilityNotes: r.accessibility_notes,
  parkingNotes: r.parking_notes,
  isIllustrative: isSample,
  order: r.display_order,
})

export const toRoom = (r: Tables<'rooms'>): Room => ({
  id: r.id,
  venueId: r.venue_id,
  name: r.name,
  description: r.description,
  accessibilityNotes: r.accessibility_notes,
  order: r.display_order,
})

export const toSpeaker = (r: Tables<'speakers'>): Speaker => ({
  id: r.id,
  conferenceId: r.conference_id,
  name: `${r.first_name} ${r.last_name}`.trim(),
  firstName: r.first_name,
  lastName: r.last_name,
  title: r.professional_title,
  organization: r.organization,
  bio: r.biography,
  photoUrl: r.photo_url,
  websiteUrl: r.website_url,
  linkedinUrl: r.linkedin_url,
  featured: r.featured,
})

export function toSession(r: Tables<'sessions'>): Session {
  return {
    id: r.id,
    conferenceId: r.conference_id,
    dayId: r.day_id,
    title: r.title,
    description: r.description ?? r.short_description,
    typeId: r.type_id,
    trackId: r.track_id,
    roomId: r.room_id,
    startsAt: r.start_at,
    endsAt: r.end_at,
    notice: r.notice,
    scheduleStatus: toScheduleStatus(r.schedule_status),
    featured: r.featured,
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
  // Only published announcements are requested, and those always have a publication time.
  publishedAt: r.published_at ?? r.created_at,
  expiresAt: r.expires_at,
})

const resourceKinds: Record<string, ResourceKind> = { external_link: 'link', document: 'document', evaluation: 'evaluation', other: 'other' }

/** Resources as the public column subset (storage_path is never readable by clients). */
export type PublicResourceRow = Omit<Tables<'resources'>, 'storage_path'>

export const toResource = (r: PublicResourceRow): Resource => ({
  id: r.id,
  conferenceId: r.conference_id,
  title: r.title,
  description: r.description,
  status: r.availability_status === 'available' ? 'available' : 'coming-soon',
  kind: resourceKinds[r.kind] ?? 'other',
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
  category: r.category,
})

export type DirectoryRow = Pick<
  Tables<'attendee_directory'>,
  | 'attendee_profile_id'
  | 'conference_id'
  | 'first_name'
  | 'last_name'
  | 'organization'
  | 'professional_title'
  | 'biography'
  | 'interests'
  | 'website_url'
  | 'linkedin_url'
  | 'public_email'
> & { speaker_id?: string | null }

/** A consented directory listing. A present public_email means the attendee chose to share it. */
export const toDirectoryProfile = (r: DirectoryRow): AttendeeProfile => ({
  id: r.attendee_profile_id,
  conferenceId: r.conference_id,
  firstName: r.first_name,
  lastName: r.last_name,
  organization: r.organization,
  title: r.professional_title,
  bio: r.biography,
  interests: r.interests ?? [],
  websiteUrl: r.website_url,
  linkedinUrl: r.linkedin_url,
  publicEmail: r.public_email,
  showPublicEmail: r.public_email !== null,
  directoryOptIn: true,
  speakerId: r.speaker_id ?? null,
})

export const OWN_PROFILE_COLUMNS =
  'id, conference_id, first_name, last_name, organization, professional_title, biography, interests, website_url, linkedin_url, public_email, show_public_email, directory_opt_in'

export type OwnProfileRow = Pick<
  Tables<'attendee_profiles'>,
  | 'id'
  | 'conference_id'
  | 'first_name'
  | 'last_name'
  | 'organization'
  | 'professional_title'
  | 'biography'
  | 'interests'
  | 'website_url'
  | 'linkedin_url'
  | 'public_email'
  | 'show_public_email'
  | 'directory_opt_in'
>

export const toOwnProfile = (r: OwnProfileRow): AttendeeProfile => ({
  id: r.id,
  conferenceId: r.conference_id,
  firstName: r.first_name,
  lastName: r.last_name,
  organization: r.organization,
  title: r.professional_title,
  bio: r.biography,
  interests: r.interests ?? [],
  websiteUrl: r.website_url,
  linkedinUrl: r.linkedin_url,
  publicEmail: r.public_email,
  showPublicEmail: r.show_public_email,
  directoryOptIn: r.directory_opt_in,
})
