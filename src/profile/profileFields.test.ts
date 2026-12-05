import { describe, expect, it } from 'vitest'
import type { AttendeeProfile } from '../data/types'
import {
  changedDetails,
  isLinkedInAddress,
  isPublishable,
  normalizeInterests,
  toDraft,
  validateDraft,
  visibleFieldLabels,
} from './profileFields'

const profile: AttendeeProfile = {
  id: 'p1',
  conferenceId: 'c1',
  firstName: 'Casey',
  lastName: 'Example',
  organization: 'Org',
  title: null,
  bio: null,
  interests: ['Trails'],
  websiteUrl: null,
  linkedinUrl: null,
  publicEmail: null,
  showPublicEmail: false,
  directoryOptIn: false,
}

describe('profile fields', () => {
  it('normalizes interests: whitespace, case-insensitive duplicates and empties', () => {
    expect(normalizeInterests(['  Trail   systems ', 'trail systems', '', 'Conservation', 'CONSERVATION'])).toEqual([
      'Trail systems',
      'Conservation',
    ])
  })

  it('requires names and validates lengths, addresses and the interest limit', () => {
    const draft = { ...toDraft(profile), firstName: ' ', bio: 'x'.repeat(501), websiteUrl: 'javascript:alert(1)', publicEmail: 'nope' }
    expect(validateDraft(draft)).toEqual({
      firstName: 'Enter your first name.',
      bio: 'Use 500 characters or fewer.',
      websiteUrl: 'Enter a full web address starting with https://',
      publicEmail: 'Enter an email address like name@example.org.',
    })
    expect(validateDraft({ ...toDraft(profile), interests: Array.from({ length: 11 }, (_, i) => `Interest ${i}`) }).interests).toBe(
      'Choose up to 10 interests.',
    )
    expect(validateDraft(toDraft(profile))).toEqual({})
  })

  it('accepts LinkedIn addresses only on linkedin.com', () => {
    expect(isLinkedInAddress('https://www.linkedin.com/in/example')).toBe(true)
    expect(isLinkedInAddress('https://linkedin.com.example.org/in/x')).toBe(false)
    expect(isLinkedInAddress('ftp://www.linkedin.com/in/x')).toBe(false)
  })

  it('reports only the fields the person changed', () => {
    const draft = { ...toDraft(profile), title: '  Director ', organization: 'Org' }
    expect(changedDetails(profile, draft)).toEqual({ title: 'Director' })
    expect(changedDetails(profile, toDraft(profile))).toEqual({})
    expect(Object.keys(changedDetails(null, draft))).toHaveLength(9)
  })

  it('lists the fields that publishing makes visible and requires a valid profile to publish', () => {
    expect(visibleFieldLabels(profile)).toEqual(['Name', 'Organization', 'Professional interests'])
    expect(isPublishable(profile)).toBe(true)
    expect(isPublishable({ ...profile, firstName: '' })).toBe(false)
    expect(isPublishable(null)).toBe(false)
  })
})
