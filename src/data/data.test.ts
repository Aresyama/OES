import { describe, expect, it } from 'vitest'
import { buildCalendar, escapeIcsText, eventUid, foldLine, formatIcsDate } from '../lib/ics'
import { toZonedIso, zonedDate, zonedTimeToInstant } from '../lib/time'
import { oes2027SampleAttendees, oes2027SampleContent } from '../prototype/oes2027Sample'
import { visibleDirectoryProfiles } from './dataSource'
import {
  conferenceTimeState,
  findConflicts,
  groupByStartTime,
  indexContent,
  overlappingSessions,
  publishedAnnouncements,
  searchProfiles,
} from './selectors'
import type { Session } from './types'

const index = indexContent(oes2027SampleContent)
const s = (id: string) => index.sessionsById.get(id)!
const fake = (id: string, start: string, end: string): Session => ({
  id,
  conferenceId: 'c',
  dayId: 'd',
  title: id,
  description: null,
  typeId: 'presentation',
  trackId: null,
  roomId: null,
  startsAt: start,
  endsAt: end,
  notice: null,
  scheduleStatus: 'scheduled',
  featured: false,
})

describe('sample data integrity', () => {
  it('has 3 days, 30 sessions, valid references and stable ids', () => {
    expect(index.days).toHaveLength(3)
    expect(oes2027SampleContent.sessions).toHaveLength(30)
    const ids = oes2027SampleContent.sessions.map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const session of oes2027SampleContent.sessions) {
      expect(index.daysById.has(session.dayId)).toBe(true)
      expect(session.trackId && index.tracksById.has(session.trackId)).toBe(true)
      expect(session.roomId && index.roomsById.has(session.roomId)).toBe(true)
      expect(Date.parse(session.endsAt)).toBeGreaterThan(Date.parse(session.startsAt))
    }
    for (const link of oes2027SampleContent.sessionSpeakers) expect(index.speakersById.has(link.speakerId)).toBe(true)
  })

  it('stores times as ISO 8601 with the conference offset (PDT in October)', () => {
    expect(s('s-d1-registration').startsAt).toBe('2027-10-05T08:00:00-07:00')
    expect(zonedDate(new Date(s('s-d1-reception').endsAt), 'America/Los_Angeles')).toBe('2027-10-05')
  })
})

describe('time zone helpers', () => {
  it('handles standard and daylight time', () => {
    expect(toZonedIso('2027-01-15', '09:00', 'America/Los_Angeles')).toBe('2027-01-15T09:00:00-08:00')
    expect(toZonedIso('2027-10-05', '09:00', 'America/New_York')).toBe('2027-10-05T09:00:00-04:00')
    expect(zonedTimeToInstant('2027-10-05', '00:00', 'America/Los_Angeles').toISOString()).toBe('2027-10-05T07:00:00.000Z')
  })
})

describe('conference time state', () => {
  const tz = 'America/Los_Angeles'
  it.each([
    ['2027-10-04T23:59:00-07:00', 'before', null],
    ['2027-10-05T00:00:00-07:00', 'during', 'd1'],
    ['2027-10-06T13:30:00-07:00', 'during', 'd2'],
    ['2027-10-07T23:59:00-07:00', 'during', 'd3'],
    ['2027-10-08T00:00:00-07:00', 'after', null],
  ])('%s is %s', (iso, phase, day) => {
    const state = conferenceTimeState(index.days, tz, new Date(iso))
    expect(state.phase).toBe(phase)
    expect(state.currentDay?.id ?? null).toBe(day)
  })

  it('evaluates boundaries in the conference time zone, not the viewer zone', () => {
    // 06:30 UTC on Oct 5 is still Oct 4 in Los Angeles.
    expect(conferenceTimeState(index.days, tz, new Date('2027-10-05T06:30:00Z')).phase).toBe('before')
  })

  it('reports unscheduled when there are no days', () => {
    expect(conferenceTimeState([], tz, new Date()).phase).toBe('unscheduled')
  })
})

describe('conflicts and grouping', () => {
  it('detects overlapping sessions', () => {
    const conflicts = findConflicts([s('s-d1-resilient'), s('s-d1-access'), s('s-d1-keynote')])
    expect(conflicts.get('s-d1-resilient')?.map((x) => x.id)).toEqual(['s-d1-access'])
    expect(conflicts.has('s-d1-keynote')).toBe(false)
  })

  it('does not treat adjacent sessions as conflicts', () => {
    // Keynote ends 10:15 when the break starts.
    expect(findConflicts([s('s-d1-keynote'), s('s-d1-break')]).size).toBe(0)
    expect(overlappingSessions(fake('a', '2027-01-01T10:00:00Z', '2027-01-01T11:00:00Z'), [fake('b', '2027-01-01T11:00:00Z', '2027-01-01T12:00:00Z')])).toEqual([])
  })

  it('detects partial and contained overlaps (field experience spans two sessions)', () => {
    const conflicts = findConflicts([s('s-d2-field'), s('s-d2-funding'), s('s-d2-impact')])
    expect(conflicts.get('s-d2-field')?.map((x) => x.id)).toEqual(['s-d2-funding', 's-d2-impact'])
    expect(conflicts.get('s-d2-funding')?.map((x) => x.id)).toEqual(['s-d2-field'])
  })

  it('groups identical start times with stable ordering', () => {
    const groups = groupByStartTime(oes2027SampleContent.sessions.filter((x) => x.dayId === 'd1'))
    const group = groups.find((g) => g.sessions.length === 3)!
    expect(group.sessions.map((x) => x.title)).toEqual([
      'Building Resilient Outdoor Economies',
      'Expanding Equitable Access to the Outdoors',
      'Recreation and Conservation Partnerships',
    ])
  })
})

describe('announcements', () => {
  it('excludes unpublished items and sorts newest first', () => {
    const before = publishedAnnouncements(oes2027SampleContent.announcements, new Date('2027-09-28T09:00:00-07:00'))
    expect(before.map((a) => a.id)).toEqual(['ann-field', 'ann-plan', 'ann-welcome'])
  })
})

describe('directory visibility', () => {
  it('includes only opted-in profiles, plus the viewer only when opted in', () => {
    const own = { ...oes2027SampleAttendees[0], id: 'me', firstName: 'Me', directoryOptIn: false }
    expect(visibleDirectoryProfiles(oes2027SampleAttendees, own)).toHaveLength(12)
    expect(visibleDirectoryProfiles(oes2027SampleAttendees, { ...own, directoryOptIn: true })).toHaveLength(13)
    expect(visibleDirectoryProfiles(oes2027SampleAttendees, null).some((p) => !p.directoryOptIn)).toBe(false)
  })

  it('searches and sorts by last name', () => {
    const results = searchProfiles(visibleDirectoryProfiles(oes2027SampleAttendees, null), 'partnerships', null)
    expect(results.map((p) => p.lastName)).toEqual(['Kim', 'Parker'])
  })
})

describe('calendar export (ICS)', () => {
  it('escapes text and folds long lines', () => {
    expect(escapeIcsText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne')
    const folded = foldLine('DESCRIPTION:' + 'x'.repeat(200))
    expect(folded.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true)
    expect(folded.split('\r\n').slice(1).every((line) => line.startsWith(' '))).toBe(true)
  })

  it('writes UTC times that match the conference-local schedule', () => {
    expect(formatIcsDate(s('s-d1-keynote').startsAt)).toBe('20271005T163000Z')
    const ics = buildCalendar(
      [
        {
          uid: eventUid('oes2027', 's-d1-keynote'),
          title: 'The Future, of; Things',
          startsAt: s('s-d1-keynote').startsAt,
          endsAt: s('s-d1-keynote').endsAt,
          description: 'Line one\nLine two',
          location: 'Main Hall, Summit Conference Center',
        },
      ],
      { name: 'Test', now: new Date('2026-12-01T00:00:00Z') },
    )
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(ics).toContain('UID:s-d1-keynote@oes2027.conferenceapp')
    expect(ics).toContain('DTSTART:20271005T163000Z')
    expect(ics).toContain('DTEND:20271005T171500Z')
    expect(ics).toContain('DTSTAMP:20261201T000000Z')
    expect(ics).toContain('SUMMARY:The Future\\, of\\; Things')
    expect(ics).toContain('DESCRIPTION:Line one\\nLine two')
    expect(ics).toContain('LOCATION:Main Hall\\, Summit Conference Center')
    expect(ics.split('\r\n').filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(1)
  })
})
