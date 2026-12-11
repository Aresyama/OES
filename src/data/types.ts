/**
 * Conference content entities. Shapes mirror the planned database tables:
 * records reference each other by stable id rather than embedding copies.
 * Timestamps are ISO 8601 with an explicit UTC offset.
 */

/**
 * Session types are configured per conference. In live mode the id is the
 * database identifier and the label is the configured name; the prototype
 * uses its own fixed ids (see src/data/sessionTypes.ts).
 */
export type SessionTypeId = string

export interface SessionType {
  id: SessionTypeId
  label: string
  order: number
}

/** Database schedule_status. Canceled sessions stay visible with a label. */
export type ScheduleStatus = 'scheduled' | 'rescheduled' | 'canceled'

export interface ConferenceDay {
  id: string
  conferenceId: string
  /** Calendar date in the conference time zone (YYYY-MM-DD). */
  date: string
  /** Optional theme, e.g. "Connect and Explore". */
  title: string | null
  order: number
}

export interface Track {
  id: string
  conferenceId: string
  name: string
  order: number
}

export interface Venue {
  id: string
  conferenceId: string
  name: string
  description: string | null
  /** Street address lines and locality, when published. Never invented for fixtures. */
  address: string | null
  city: string | null
  region: string | null
  postalCode: string | null
  country: string | null
  latitude: number | null
  longitude: number | null
  mapUrl: string | null
  accessibilityNotes: string | null
  parkingNotes: string | null
  /** True when the venue is a placeholder, not confirmed information. */
  isIllustrative: boolean
  order: number
}

export interface Room {
  id: string
  venueId: string
  name: string
  description: string | null
  accessibilityNotes: string | null
  order: number
}

export interface Speaker {
  id: string
  conferenceId: string
  name: string
  /** Separate name parts when known (live data). */
  firstName?: string
  lastName?: string
  title: string | null
  organization: string | null
  bio: string | null
  photoUrl: string | null
  websiteUrl: string | null
  linkedinUrl: string | null
  featured: boolean
}

export interface Session {
  id: string
  conferenceId: string
  dayId: string
  title: string
  description: string | null
  typeId: SessionTypeId
  trackId: string | null
  roomId: string | null
  startsAt: string
  endsAt: string
  /** Special instructions or notices shown prominently on the session details page. */
  notice: string | null
  scheduleStatus: ScheduleStatus
  featured: boolean
}

export interface SessionSpeaker {
  sessionId: string
  speakerId: string
  order: number
}

export type AnnouncementPriority = 'information' | 'update' | 'urgent'

export interface Announcement {
  id: string
  conferenceId: string
  title: string
  body: string
  priority: AnnouncementPriority
  publishedAt: string
  /** Urgent announcements stop being highlighted after this time. */
  expiresAt: string | null
}

export type ResourceStatus = 'coming-soon' | 'available'
export type ResourceKind = 'link' | 'document' | 'evaluation' | 'other'

export interface Resource {
  id: string
  conferenceId: string
  title: string
  description: string | null
  status: ResourceStatus
  /** The database resource kinds: external_link, document, evaluation, other. */
  kind: ResourceKind
  url: string | null
  order: number
}

export interface Sponsor {
  id: string
  conferenceId: string
  name: string
  tier: string | null
  description: string | null
  logoUrl: string | null
  websiteUrl: string | null
  isPlaceholder: boolean
  order: number
}

export interface ConferenceInformationItem {
  id: string
  conferenceId: string
  title: string
  body: string
  /** True when the item is a placeholder awaiting confirmed information. */
  isPending: boolean
  order: number
  /** Organizer-chosen category; "Privacy" marks the conference's privacy notice. */
  category?: string | null
}

export interface AttendeeProfile {
  id: string
  conferenceId: string
  firstName: string
  lastName: string
  organization: string | null
  title: string | null
  bio: string | null
  interests: string[]
  websiteUrl: string | null
  linkedinUrl: string | null
  /** Separate from any sign-in email; never copied automatically. */
  publicEmail: string | null
  showPublicEmail: boolean
  directoryOptIn: boolean
  /** Published speaker record, present only when the attendee chose to show it in the directory. */
  speakerId?: string | null
}

export interface PersonalAgendaEntry {
  conferenceId: string
  userId: string
  sessionId: string
  addedAt: string
}

/** Public (non-personal) content for one conference, loaded as a bundle. */
export interface ConferenceContent {
  conferenceId: string
  /** True for fictional prototype content. */
  isSample: boolean
  welcomeMessage: string | null
  days: ConferenceDay[]
  sessionTypes: SessionType[]
  tracks: Track[]
  venues: Venue[]
  rooms: Room[]
  speakers: Speaker[]
  sessions: Session[]
  sessionSpeakers: SessionSpeaker[]
  announcements: Announcement[]
  resources: Resource[]
  sponsors: Sponsor[]
  information: ConferenceInformationItem[]
}
