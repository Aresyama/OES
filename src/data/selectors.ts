import { intervalsOverlap, zonedDate, zonedTimeToInstant, addDays } from '../lib/time'
import type {
  Announcement,
  AttendeeProfile,
  ConferenceContent,
  ConferenceDay,
  Room,
  ScheduleStatus,
  Session,
  SessionType,
  SessionTypeId,
  Speaker,
  Track,
  Venue,
} from './types'

export interface ContentIndex {
  content: ConferenceContent
  sessionsById: Map<string, Session>
  roomsById: Map<string, Room>
  venuesById: Map<string, Venue>
  tracksById: Map<string, Track>
  sessionTypesById: Map<string, SessionType>
  speakersById: Map<string, Speaker>
  daysById: Map<string, ConferenceDay>
  speakersBySession: Map<string, Speaker[]>
  sessionsBySpeaker: Map<string, Session[]>
  days: ConferenceDay[]
}

export function compareSessions(a: Session, b: Session): number {
  return (
    Date.parse(a.startsAt) - Date.parse(b.startsAt) ||
    Date.parse(a.endsAt) - Date.parse(b.endsAt) ||
    a.title.localeCompare(b.title) ||
    a.id.localeCompare(b.id)
  )
}

export function indexContent(content: ConferenceContent): ContentIndex {
  const byId = <T extends { id: string }>(items: readonly T[]) => new Map(items.map((item) => [item.id, item]))
  const speakersById = byId(content.speakers)
  const sessionsById = byId(content.sessions)
  const speakersBySession = new Map<string, Speaker[]>()
  const sessionsBySpeaker = new Map<string, Session[]>()
  for (const link of [...content.sessionSpeakers].sort((a, b) => a.order - b.order)) {
    const speaker = speakersById.get(link.speakerId)
    const session = sessionsById.get(link.sessionId)
    if (!speaker || !session) continue
    speakersBySession.set(link.sessionId, [...(speakersBySession.get(link.sessionId) ?? []), speaker])
    sessionsBySpeaker.set(link.speakerId, [...(sessionsBySpeaker.get(link.speakerId) ?? []), session])
  }
  for (const list of sessionsBySpeaker.values()) list.sort(compareSessions)
  return {
    content,
    sessionsById,
    roomsById: byId(content.rooms),
    venuesById: byId(content.venues),
    tracksById: byId(content.tracks),
    sessionTypesById: byId(content.sessionTypes),
    speakersById,
    daysById: byId(content.days),
    speakersBySession,
    sessionsBySpeaker,
    days: [...content.days].sort((a, b) => a.order - b.order || a.date.localeCompare(b.date)),
  }
}

export function sessionLocation(index: ContentIndex, session: Session): { room: Room | null; venue: Venue | null } {
  const room = session.roomId ? (index.roomsById.get(session.roomId) ?? null) : null
  const venue = room ? (index.venuesById.get(room.venueId) ?? null) : null
  return { room, venue }
}

export function sessionLocationLabel(index: ContentIndex, session: Session): string | null {
  const { room, venue } = sessionLocation(index, session)
  if (room && venue) return `${room.name}, ${venue.name}`
  return room?.name ?? venue?.name ?? null
}

export function sessionsForDay(index: ContentIndex, dayId: string): Session[] {
  return index.content.sessions.filter((s) => s.dayId === dayId).sort(compareSessions)
}

export interface SessionFilters {
  query: string
  trackId: string | null
  typeId: SessionTypeId | null
}

export function filterSessions(index: ContentIndex, sessions: readonly Session[], filters: SessionFilters): Session[] {
  const terms = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return sessions.filter((session) => {
    if (filters.trackId && session.trackId !== filters.trackId) return false
    if (filters.typeId && session.typeId !== filters.typeId) return false
    if (terms.length === 0) return true
    const haystack = [
      session.title,
      session.description ?? '',
      sessionLocationLabel(index, session) ?? '',
      ...(index.speakersBySession.get(session.id) ?? []).map((s) => s.name),
    ]
      .join(' ')
      .toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}

export interface StartTimeGroup {
  startsAt: string
  sessions: Session[]
}

/** Groups chronologically sorted sessions that share an identical start time. */
export function groupByStartTime(sessions: readonly Session[]): StartTimeGroup[] {
  const groups: StartTimeGroup[] = []
  for (const session of [...sessions].sort(compareSessions)) {
    const last = groups[groups.length - 1]
    if (last && Date.parse(last.startsAt) === Date.parse(session.startsAt)) last.sessions.push(session)
    else groups.push({ startsAt: session.startsAt, sessions: [session] })
  }
  return groups
}

/**
 * Map of session id to the other sessions in the set it overlaps. Adjacent
 * sessions do not conflict, and canceled sessions conflict with nothing.
 */
export function findConflicts(sessions: readonly Session[]): Map<string, Session[]> {
  const conflicts = new Map<string, Session[]>()
  const sorted = sessions.filter((s) => !isCanceled(s)).sort(compareSessions)
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i]
      const b = sorted[j]
      if (Date.parse(b.startsAt) >= Date.parse(a.endsAt)) break
      if (intervalsOverlap(a.startsAt, a.endsAt, b.startsAt, b.endsAt)) {
        conflicts.set(a.id, [...(conflicts.get(a.id) ?? []), b])
        conflicts.set(b.id, [...(conflicts.get(b.id) ?? []), a])
      }
    }
  }
  return conflicts
}

/** Sessions in `candidates` that overlap `session` (excluding itself and canceled sessions). */
export function overlappingSessions(session: Session, candidates: readonly Session[]): Session[] {
  return candidates
    .filter((c) => c.id !== session.id && !isCanceled(c) && intervalsOverlap(session.startsAt, session.endsAt, c.startsAt, c.endsAt))
    .sort(compareSessions)
}

export type ConferencePhase = 'before' | 'during' | 'after' | 'unscheduled'

export interface ConferenceTimeState {
  phase: ConferencePhase
  currentDay: ConferenceDay | null
}

/** Before, during or after the conference, using day dates in the conference time zone. */
export function conferenceTimeState(days: readonly ConferenceDay[], timeZone: string, now: Date): ConferenceTimeState {
  if (days.length === 0) return { phase: 'unscheduled', currentDay: null }
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  const start = zonedTimeToInstant(sorted[0].date, '00:00', timeZone)
  const end = zonedTimeToInstant(addDays(sorted[sorted.length - 1].date, 1), '00:00', timeZone)
  if (now < start) return { phase: 'before', currentDay: null }
  if (now >= end) return { phase: 'after', currentDay: null }
  const today = zonedDate(now, timeZone)
  return { phase: 'during', currentDay: sorted.find((d) => d.date === today) ?? null }
}

export const isCanceled = (session: Pick<Session, 'scheduleStatus'>): boolean => session.scheduleStatus === 'canceled'

/** Sessions in progress at `now`. Canceled sessions are never recommended. */
export function sessionsHappeningNow(sessions: readonly Session[], now: Date): Session[] {
  const t = now.getTime()
  return sessions
    .filter((s) => !isCanceled(s) && Date.parse(s.startsAt) <= t && t < Date.parse(s.endsAt))
    .sort(compareSessions)
}

/** Sessions starting after `now`. Canceled sessions are never recommended. */
export function upcomingSessions(sessions: readonly Session[], now: Date): Session[] {
  return sessions.filter((s) => !isCanceled(s) && Date.parse(s.startsAt) > now.getTime()).sort(compareSessions)
}

export const scheduleStatusLabel: Record<ScheduleStatus, string | null> = {
  scheduled: null,
  rescheduled: 'Rescheduled',
  canceled: 'Canceled',
}

const priorityRank: Record<Announcement['priority'], number> = { urgent: 0, update: 1, information: 2 }

/**
 * Announcements that are currently visible: published by `now` and not yet
 * expired. Evaluated against the clock on every render, so an announcement
 * stops appearing when it expires even if refreshing fails. Newest first.
 */
export function publishedAnnouncements(announcements: readonly Announcement[], now: Date): Announcement[] {
  const t = now.getTime()
  return announcements
    .filter((a) => Date.parse(a.publishedAt) <= t && (!a.expiresAt || Date.parse(a.expiresAt) > t))
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || priorityRank[a.priority] - priorityRank[b.priority])
}

export function activeUrgentAnnouncements(announcements: readonly Announcement[], now: Date): Announcement[] {
  return publishedAnnouncements(announcements, now).filter((a) => a.priority === 'urgent')
}

export const announcementPriorityLabel: Record<Announcement['priority'], string> = {
  urgent: 'Urgent',
  update: 'Update',
  information: 'Information',
}

export function attendeeDisplayName(profile: Pick<AttendeeProfile, 'firstName' | 'lastName'>): string {
  return `${profile.firstName} ${profile.lastName}`.trim()
}

export function sortProfilesAlphabetically(profiles: readonly AttendeeProfile[]): AttendeeProfile[] {
  return [...profiles].sort(
    (a, b) =>
      a.lastName.localeCompare(b.lastName, undefined, { sensitivity: 'base' }) ||
      a.firstName.localeCompare(b.firstName, undefined, { sensitivity: 'base' }) ||
      a.id.localeCompare(b.id),
  )
}

/** Search over names, organizations, titles and interests; the interest filter ignores case. */
/**
 * Filters by interest and search terms (name, organization, title,
 * interests), alphabetical. `extraText` adds private text searched only in
 * the owner's own view (Saved People notes); it never applies to the shared directory.
 */
export function searchProfiles(
  profiles: readonly AttendeeProfile[],
  query: string,
  interest: string | null,
  extraText?: (profile: AttendeeProfile) => string | null,
): AttendeeProfile[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const wanted = interest?.toLocaleLowerCase()
  return sortProfilesAlphabetically(
    profiles.filter((p) => {
      if (wanted && !p.interests.some((i) => i.toLocaleLowerCase() === wanted)) return false
      const haystack = [attendeeDisplayName(p), p.organization ?? '', p.title ?? '', ...p.interests, extraText?.(p) ?? '']
        .join(' ')
        .toLowerCase()
      return terms.every((term) => haystack.includes(term))
    }),
  )
}

/** Interests used in the directory, case-insensitively unique, alphabetical. */
export function directoryInterests(profiles: readonly AttendeeProfile[]): string[] {
  const byKey = new Map<string, string>()
  for (const interest of profiles.flatMap((p) => p.interests)) {
    const key = interest.toLocaleLowerCase()
    if (!byKey.has(key)) byKey.set(key, interest)
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b))
}

export function sessionTypeLabel(index: ContentIndex, typeId: SessionTypeId): string {
  return index.sessionTypesById.get(typeId)?.label ?? 'Session'
}

/** Configured session types that have sessions, in their configured order. */
export function sessionTypeOptions(index: ContentIndex): Array<{ value: SessionTypeId; label: string }> {
  const used = new Set(index.content.sessions.map((s) => s.typeId))
  return index.content.sessionTypes
    .filter((t) => used.has(t.id))
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label))
    .map((t) => ({ value: t.id, label: t.label }))
}

/** Speakers flagged as featured, plus speakers of featured sessions that are not canceled. */
export function featuredSpeakers(index: ContentIndex): Speaker[] {
  const featured = new Map<string, Speaker>()
  for (const speaker of index.content.speakers) if (speaker.featured) featured.set(speaker.id, speaker)
  for (const session of [...index.content.sessions].sort(compareSessions)) {
    if (!session.featured || isCanceled(session)) continue
    for (const speaker of index.speakersBySession.get(session.id) ?? []) featured.set(speaker.id, speaker)
  }
  return [...featured.values()]
}
