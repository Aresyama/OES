import { describe, expect, it } from 'vitest'
import { conferenceDayCount, defaultReuseOptions, notCopied, sortAssignments, suggestSlug, validateNextConference } from './lifecycle'

const draft = {
  sourceConferenceId: 'conf-1',
  name: 'Example Conference 2028',
  shortName: 'Example 2028',
  slug: 'example-2028',
  startDate: '2028-10-03',
  endDate: '2028-10-05',
  timeZone: 'America/Los_Angeles',
}

describe('create next conference rules', () => {
  it('accepts complete details', () => {
    expect(validateNextConference(draft)).toEqual({})
  })

  it('requires explicit dates and never infers them', () => {
    expect(validateNextConference({ ...draft, startDate: '', endDate: '' })).toMatchObject({ startDate: expect.any(String), endDate: expect.any(String) })
    expect(validateNextConference({ ...draft, endDate: '2028-10-02' }).endDate).toMatch(/on or after/)
    expect(validateNextConference({ ...draft, endDate: '2028-10-20' }).endDate).toMatch(/at most 14 days/)
  })

  it('validates the web address and time zone like the database', () => {
    expect(validateNextConference({ ...draft, slug: 'Bad Slug' }).slug).toBeDefined()
    expect(validateNextConference({ ...draft, slug: 'double--hyphen' }).slug).toBeDefined()
    expect(validateNextConference({ ...draft, timeZone: 'Mars/Base' }).timeZone).toBeDefined()
    expect(validateNextConference({ ...draft, sourceConferenceId: '' }).sourceConferenceId).toBeDefined()
  })

  it('counts generated days across month boundaries', () => {
    expect(conferenceDayCount('2028-10-03', '2028-10-05')).toBe(3)
    expect(conferenceDayCount('2028-02-28', '2028-03-01')).toBe(3)
    expect(conferenceDayCount('2028-10-05', '2028-10-03')).toBe(0)
    expect(conferenceDayCount('', '2028-10-03')).toBe(0)
  })

  it('suggests a web address for review', () => {
    expect(suggestSlug('Example Summit 2028!')).toBe('example-summit-2028')
    expect(suggestSlug('  Café Days ')).toBe('cafe-days')
  })

  it('copies only brand colors, session types and tracks by default and lists what never carries forward', () => {
    expect(defaultReuseOptions).toEqual({ brand_colors: true, session_types: true, tracks: true, venues: false, rooms: false, information: false })
    expect(notCopied.join(' ')).toMatch(/Sessions/)
    expect(notCopied.join(' ')).toMatch(/Registrations/)
    expect(notCopied.join(' ')).toMatch(/Administrator assignments/)
  })

  it('sorts assigned conferences newest first', () => {
    const a = (id: string, startDate: string | null) => ({ conferenceId: id, organizationId: 'o', slug: id, name: id, status: 'draft', startDate, endDate: startDate })
    expect(sortAssignments([a('old', '2025-01-01'), a('new', '2028-01-01'), a('tba', null)]).map((x) => x.conferenceId)).toEqual(['tba', 'new', 'old'])
  })
})
