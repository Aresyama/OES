import type { ConferenceContent } from './types'

/**
 * Keeps only records whose related records are also in the published set,
 * mirroring the public Row Level Security policies. Queries already request
 * published rows only; this guards relationships so an administrator (whose
 * policies also return drafts) sees exactly what the public sees.
 */
export function restrictToPublishedGraph(content: ConferenceContent): ConferenceContent {
  const ids = <T extends { id: string }>(items: readonly T[]) => new Set(items.map((item) => item.id))
  const venueIds = ids(content.venues)
  const rooms = content.rooms.filter((room) => venueIds.has(room.venueId))
  const dayIds = ids(content.days)
  const typeIds = ids(content.sessionTypes)
  const trackIds = ids(content.tracks)
  const roomIds = ids(rooms)
  const sessions = content.sessions.filter(
    (s) =>
      dayIds.has(s.dayId) &&
      typeIds.has(s.typeId) &&
      (s.trackId === null || trackIds.has(s.trackId)) &&
      (s.roomId === null || roomIds.has(s.roomId)),
  )
  const sessionIds = ids(sessions)
  const speakerIds = ids(content.speakers)
  const sessionSpeakers = content.sessionSpeakers.filter((l) => sessionIds.has(l.sessionId) && speakerIds.has(l.speakerId))
  return { ...content, rooms, sessions, sessionSpeakers }
}
