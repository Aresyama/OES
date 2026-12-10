import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { getConferenceBySlug } from './conferenceRepository'
import { DATES_TBA, formatConferenceDates } from './format'
import { conferencePath } from './paths'

describe('conference configuration', () => {
  it('resolves the first conference by slug (case-insensitive)', () => {
    const conference = getConferenceBySlug('OES2027')
    expect(conference?.name).toBe('Outdoor Economy Summit 2027')
    expect(conference?.shortName).toBe('Outdoor Economy Summit')
    expect(conference?.year).toBe(2027)
    expect(conference?.location).toBe('Arcata, California')
    expect(conference?.timeZone).toBe('America/Los_Angeles')
  })

  it('keeps unannounced official details null', () => {
    const conference = getConferenceBySlug('oes2027')
    expect(conference?.startDate).toBeNull()
    expect(conference?.endDate).toBeNull()
    expect(conference?.registrationUrl).toBeNull()
    expect(conference?.organizerContact).toBeNull()
    expect(conference?.branding.logoUrl).toBeNull()
  })

  it('returns null for unknown or missing slugs', () => {
    expect(getConferenceBySlug('nope')).toBeNull()
    expect(getConferenceBySlug(undefined)).toBeNull()
  })
})

describe('formatConferenceDates', () => {
  it('returns a TBA label when dates are unset', () => {
    expect(formatConferenceDates({ startDate: null, endDate: null })).toBe(DATES_TBA)
  })

  it('formats single days and ranges without time zone drift', () => {
    expect(formatConferenceDates({ startDate: '2027-05-04', endDate: null })).toBe('May 4, 2027')
    expect(formatConferenceDates({ startDate: '2027-05-04', endDate: '2027-05-06' })).toMatch(/May 4\s*.\s*6, 2027/)
  })
})

describe('conferencePath', () => {
  it('builds conference-scoped paths', () => {
    expect(conferencePath('abc')).toBe('/c/abc')
    expect(conferencePath('abc', 'myAgenda')).toBe('/c/abc/my-agenda')
  })
})

describe('reusable components contain no event-specific values', () => {
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((name: string) => {
      const path = join(dir, name)
      return statSync(path).isDirectory() ? files(path) : path.endsWith('.tsx') || path.endsWith('.ts') ? [path] : []
    })
  }

  const sources = ['src/components', 'src/admin', 'src/pages/admin'].flatMap((dir) => files(join(process.cwd(), dir)))
  it.each(sources.filter((f) => !f.includes('.test.')))('%s', (file) => {
    const source = readFileSync(file, 'utf8')
    for (const forbidden of [/Outdoor Economy/i, /oes2027/i, /Arcata/i, /\bsummit\b/i, /#173c34/i, /#2e5445/i]) {
      expect(source).not.toMatch(forbidden)
    }
  })
})
