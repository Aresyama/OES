import { formatCalendarDate, formatTime, formatTimeRange } from '../lib/time'
import type { ProgramData, RoomRow, SessionRow, VenueRow } from './api'
import { toLocalParts } from './zonedTime'

/** Overlap means one session starts before the other ends; adjacent sessions do not overlap. */
const overlaps = (a: { start_at: string; end_at: string }, b: { start_at: string; end_at: string }) =>
  Date.parse(a.start_at) < Date.parse(b.end_at) && Date.parse(b.start_at) < Date.parse(a.end_at)

export interface ScheduleConflict {
  kind: 'room' | 'speaker'
  other: SessionRow
  /** Speaker name for speaker conflicts. */
  speakerName?: string
}

/**
 * Room and speaker conflicts for a session being edited. Canceled sessions are
 * excluded on both sides; concurrent sessions in different rooms are fine.
 * Warnings only: organizers may proceed with intentional overlaps.
 */
export function findScheduleConflicts(
  candidate: { id: string | null; start_at: string; end_at: string; room_id: string | null; schedule_status: string; speakerIds: string[] },
  program: Pick<ProgramData, 'sessions' | 'links' | 'speakers'>,
): ScheduleConflict[] {
  if (candidate.schedule_status === 'canceled') return []
  const others = program.sessions.filter((s) => s.id !== candidate.id && s.schedule_status !== 'canceled' && overlaps(s, candidate))
  const conflicts: ScheduleConflict[] = []
  for (const other of others) {
    if (candidate.room_id && other.room_id === candidate.room_id) conflicts.push({ kind: 'room', other })
  }
  const speakerNames = new Map(program.speakers.map((s) => [s.id, `${s.first_name} ${s.last_name}`.trim()]))
  for (const link of program.links) {
    if (!candidate.speakerIds.includes(link.speaker_id)) continue
    const other = others.find((s) => s.id === link.session_id)
    if (other) conflicts.push({ kind: 'speaker', other, speakerName: speakerNames.get(link.speaker_id) })
  }
  return conflicts
}

export function locationLabel(roomId: string | null, rooms: RoomRow[], venues: VenueRow[]): string | null {
  const room = rooms.find((r) => r.id === roomId)
  if (!room) return null
  const venue = venues.find((v) => v.id === room.venue_id)
  return venue ? `${room.name}, ${venue.name}` : room.name
}

export function sessionWhen(session: Pick<SessionRow, 'start_at' | 'end_at'>, timeZone: string): string {
  const { date } = toLocalParts(session.start_at, timeZone)
  return `${formatCalendarDate(date, 'medium')}, ${formatTimeRange(session.start_at, session.end_at, timeZone)}`
}

export type ScheduleChange = 'location' | 'time' | 'canceled'

/** What changed for attendees between two confirmed versions of a published session. */
export function scheduleChange(before: SessionRow, after: SessionRow): ScheduleChange | null {
  if (before.status !== 'published' && after.status !== 'published') return null
  if (after.schedule_status === 'canceled' && before.schedule_status !== 'canceled') return 'canceled'
  if (after.schedule_status === 'canceled') return null
  if (before.start_at !== after.start_at || before.end_at !== after.end_at) return 'time'
  if (before.room_id !== after.room_id) return 'location'
  return null
}

/**
 * Editable announcement draft for a confirmed schedule change. Uses only
 * confirmed session information; parts that are unknown are left out rather
 * than written as placeholders.
 */
export function scheduleChangeAnnouncement(
  change: ScheduleChange,
  session: SessionRow,
  program: Pick<ProgramData, 'rooms' | 'venues'>,
  timeZone: string,
): { title: string; message: string; priority: 'update' } {
  const where = locationLabel(session.room_id, program.rooms, program.venues)
  const day = formatCalendarDate(toLocalParts(session.start_at, timeZone).date, 'medium')
  const at = `${day} at ${formatTime(session.start_at, timeZone)}`
  if (change === 'canceled') {
    return {
      title: `Session canceled: ${session.title}`,
      message: `The session scheduled for ${at} has been canceled.`,
      priority: 'update',
    }
  }
  if (change === 'location') {
    return {
      title: `Room change: ${session.title}`,
      message: where
        ? `This session will now take place in ${where} at ${formatTime(session.start_at, timeZone)}.`
        : `The location of this session has changed. It takes place at ${formatTime(session.start_at, timeZone)}. Please check the conference schedule for details.`,
      priority: 'update',
    }
  }
  return {
    title: `Schedule update: ${session.title}`,
    message:
      `This session is now scheduled for ${at}${where ? ` at ${where}` : ''}. Please check the updated conference schedule. ` +
      'Previously downloaded calendar events will not automatically update.',
    priority: 'update',
  }
}

export const speakerName = (row: { first_name: string; last_name: string }) => `${row.first_name} ${row.last_name}`.trim()
