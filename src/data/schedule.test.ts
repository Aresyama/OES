import { describe, expect, it } from 'vitest'
import { buildCalendar } from '../lib/ics'
import { directionsUrl, formatAddress, safeHttpUrl } from '../lib/url'
import { emptyContent } from './dataSource'
import { restrictToPublishedGraph } from './publicContent'
import {
  activeUrgentAnnouncements,
  conferenceTimeState,
  featuredSpeakers,
  filterSessions,
  findConflicts,
  groupByStartTime,
  indexContent,
  overlappingSessions,
  publishedAnnouncements,
  sessionsHappeningNow,
  sessionsForDay,
  sessionTypeOptions,
  upcomingSessions,
} from './selectors'
import type { Announcement, ConferenceContent, Session } from './types'

/** Synthetic five-day conference in New York time with conference-specific session types. */
const TZ = 'America/New_York'
const C = 'conf-ny'

function session(id: string, dayId: string, startsAt: string, endsAt: string, overrides: Partial<Session> = {}): Session {
  return {
    id,
    conferenceId: C,
    dayId,
    title: id,
    description: null,
    typeId: 'type-talk',
    trackId: null,
    roomId: null,
    startsAt,
    endsAt,
    notice: null,
    scheduleStatus: 'scheduled',
    featured: false,
    ...overrides,
  }
}

function content(): ConferenceContent {
  const base = emptyContent(C)
  return {
    ...base,
    days: ['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05'].map((date, i) => ({
      id: `day-${i + 1}`,
      conferenceId: C,
      date,
      title: null,
      order: i + 1,
    })),
    sessionTypes: [
      { id: 'type-river', label: 'River Restoration Walk', order: 2 },
      { id: 'type-talk', label: 'Lightning Talk', order: 1 },
    ],
    tracks: [{ id: 'track-a', conferenceId: C, name: 'Watersheds', order: 1 }],
    venues: [
      {
        id: 'venue-a',
        conferenceId: C,
        name: 'Riverside Hall',
        description: null,
        address: null,
        city: null,
        region: null,
        postalCode: null,
        country: null,
        latitude: null,
        longitude: null,
        mapUrl: null,
        accessibilityNotes: null,
        parkingNotes: null,
        isIllustrative: true,
        order: 1,
      },
    ],
    rooms: [{ id: 'room-a', venueId: 'venue-a', name: 'Boathouse', description: null, accessibilityNotes: null, order: 1 }],
    speakers: [
      { id: 'spk-a', conferenceId: C, name: 'Rae Fisher', title: null, organization: null, bio: null, photoUrl: null, websiteUrl: null, linkedinUrl: null, featured: false },
      { id: 'spk-b', conferenceId: C, name: 'Sol Banks', title: null, organization: null, bio: null, photoUrl: null, websiteUrl: null, linkedinUrl: null, featured: true },
    ],
    sessions: [
      session('opening', 'day-1', '2027-03-01T14:00:00Z', '2027-03-01T15:00:00Z', { featured: true, title: 'Opening Talk' }),
      session('walk', 'day-1', '2027-03-01T14:00:00Z', '2027-03-01T16:00:00Z', {
        typeId: 'type-river',
        trackId: 'track-a',
        roomId: 'room-a',
        title: 'Estuary Walk',
        description: 'Meet at the boat launch.',
      }),
      session('canceled', 'day-1', '2027-03-01T14:30:00Z', '2027-03-01T15:30:00Z', { scheduleStatus: 'canceled', featured: true }),
      session('moved', 'day-1', '2027-03-01T17:00:00Z', '2027-03-01T18:00:00Z', { scheduleStatus: 'rescheduled', roomId: 'room-a' }),
      session('day5', 'day-5', '2027-03-05T14:00:00Z', '2027-03-05T15:00:00Z'),
    ],
    sessionSpeakers: [
      { sessionId: 'walk', speakerId: 'spk-a', order: 0 },
      { sessionId: 'canceled', speakerId: 'spk-a', order: 0 },
      { sessionId: 'opening', speakerId: 'spk-b', order: 0 },
    ],
  }
}

describe('schedule selectors with conference-specific configuration', () => {
  it('supports any number of days and evaluates them in the conference time zone', () => {
    const index = indexContent(content())
    expect(index.days).toHaveLength(5)
    // 2027-03-05 23:30 in New York is already March 6 in UTC: still the last day.
    expect(conferenceTimeState(index.days, TZ, new Date('2027-03-06T04:30:00Z'))).toMatchObject({
      phase: 'during',
      currentDay: { id: 'day-5' },
    })
    expect(conferenceTimeState(index.days, TZ, new Date('2027-03-06T05:30:00Z')).phase).toBe('after')
    expect(conferenceTimeState(index.days, TZ, new Date('2027-03-01T04:30:00Z')).phase).toBe('before')
  })

  it('offers configured session types in configured order, only when used', () => {
    expect(sessionTypeOptions(indexContent(content()))).toEqual([
      { value: 'type-talk', label: 'Lightning Talk' },
      { value: 'type-river', label: 'River Restoration Walk' },
    ])
  })

  it('groups concurrent sessions and keeps canceled sessions in the schedule', () => {
    const index = indexContent(content())
    const groups = groupByStartTime(sessionsForDay(index, 'day-1'))
    expect(groups.map((g) => g.sessions.map((s) => s.id))).toEqual([['opening', 'walk'], ['canceled'], ['moved']])
  })

  it('combines search, track and type filters using stable ids', () => {
    const index = indexContent(content())
    const day = sessionsForDay(index, 'day-1')
    expect(filterSessions(index, day, { query: 'boathouse', trackId: null, typeId: null }).map((s) => s.id)).toEqual(['walk', 'moved'])
    expect(filterSessions(index, day, { query: 'fisher', trackId: 'track-a', typeId: 'type-river' }).map((s) => s.id)).toEqual(['walk'])
    expect(filterSessions(index, day, { query: 'launch', trackId: null, typeId: 'type-talk' })).toEqual([])
  })

  it('never recommends canceled sessions as happening now or upcoming', () => {
    const sessions = content().sessions
    expect(sessionsHappeningNow(sessions, new Date('2027-03-01T14:45:00Z')).map((s) => s.id)).toEqual(['opening', 'walk'])
    expect(upcomingSessions(sessions, new Date('2027-03-01T14:15:00Z')).map((s) => s.id)).toEqual(['moved', 'day5'])
  })

  it('ignores canceled sessions for overlap warnings', () => {
    const sessions = content().sessions
    expect(findConflicts(sessions).has('canceled')).toBe(false)
    expect(overlappingSessions(sessions[0], sessions).map((s) => s.id)).toEqual(['walk'])
  })

  it('features flagged speakers and speakers of featured sessions that are not canceled', () => {
    expect(featuredSpeakers(indexContent(content())).map((s) => s.id)).toEqual(['spk-b'])
  })
})

describe('publication graph', () => {
  it('drops relationships to records outside the published set', () => {
    const c = content()
    const restricted = restrictToPublishedGraph({ ...c, venues: [], speakers: c.speakers.slice(1) })
    expect(restricted.rooms).toEqual([])
    expect(restricted.sessions.map((s) => s.id)).toEqual(['opening', 'canceled', 'day5'])
    expect(restricted.sessionSpeakers).toEqual([{ sessionId: 'opening', speakerId: 'spk-b', order: 0 }])
  })
})

describe('announcement visibility', () => {
  const a = (id: string, publishedAt: string, expiresAt: string | null, priority: Announcement['priority'] = 'urgent'): Announcement => ({
    id,
    conferenceId: C,
    title: id,
    body: '',
    priority,
    publishedAt,
    expiresAt,
  })
  const list = [
    a('future', '2027-03-02T00:00:00Z', null),
    a('expired', '2027-02-01T00:00:00Z', '2027-03-01T00:00:00Z'),
    a('current', '2027-02-01T00:00:00Z', '2027-03-03T00:00:00Z'),
    a('info', '2027-02-02T00:00:00Z', null, 'information'),
  ]

  it('shows only announcements inside their publication window', () => {
    expect(publishedAnnouncements(list, new Date('2027-03-01T12:00:00Z')).map((x) => x.id)).toEqual(['info', 'current'])
  })

  it('stops presenting an announcement once it expires, without a refresh', () => {
    expect(activeUrgentAnnouncements(list, new Date('2027-03-02T23:59:00Z')).map((x) => x.id)).toEqual(['future', 'current'])
    expect(activeUrgentAnnouncements(list, new Date('2027-03-03T00:00:00Z')).map((x) => x.id)).toEqual(['future'])
  })
})

describe('external links', () => {
  it('accepts only absolute http(s) addresses', () => {
    expect(safeHttpUrl('https://example.org/map')).toBe('https://example.org/map')
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull()
    expect(safeHttpUrl('/relative')).toBeNull()
    expect(safeHttpUrl(null)).toBeNull()
  })

  it('builds addresses and directions only from published details', () => {
    const none = { address: null, city: null, region: null, postalCode: null, country: null, latitude: null, longitude: null }
    expect(formatAddress(none)).toBeNull()
    expect(directionsUrl(none)).toBeNull()
    expect(directionsUrl({ ...none, city: 'Somewhere' })).toBeNull()
    const placed = { ...none, address: '1 Example Way', city: 'Example City', region: 'CA', postalCode: '00000' }
    expect(formatAddress(placed)).toBe('1 Example Way, Example City, CA 00000')
    expect(directionsUrl(placed)).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=1%20Example%20Way%2C%20Example%20City%2C%20CA%2000000',
    )
    expect(directionsUrl({ ...none, latitude: 40.5, longitude: -74.25 })).toContain('destination=40.5%2C-74.25')
  })
})

describe('calendar export of a rescheduled session', () => {
  it('uses the current time with a stable identifier', () => {
    const moved = content().sessions[3]
    const ics = buildCalendar([{ uid: 'moved@conf.conferenceapp', title: moved.title, startsAt: moved.startsAt, endsAt: moved.endsAt }], {
      name: 'Test',
      now: new Date('2027-01-01T00:00:00Z'),
    })
    expect(ics).toContain('UID:moved@conf.conferenceapp')
    expect(ics).toContain('DTSTART:20270301T170000Z')
    expect(ics).toContain('DTEND:20270301T180000Z')
  })
})
