import type { AttendeeProfile } from '../data/types'

/** Professional fields an attendee edits with "Save changes". Consent is never part of them. */
export interface ProfileDetails {
  firstName: string
  lastName: string
  organization: string | null
  title: string | null
  bio: string | null
  interests: string[]
  websiteUrl: string | null
  linkedinUrl: string | null
  publicEmail: string | null
}

export type ProfileDetailKey = keyof ProfileDetails

/** Limits within the database constraints (names 100, organization and title 200, biography 1000, 20 interests). */
export const profileLimits = {
  name: 100,
  organization: 150,
  title: 150,
  bio: 500,
  url: 500,
  email: 254,
  interestLength: 40,
  interestCount: 10,
} as const

/** Form state: every field as text, interests as a list. */
export interface ProfileDraft {
  firstName: string
  lastName: string
  organization: string
  title: string
  bio: string
  interests: string[]
  websiteUrl: string
  linkedinUrl: string
  publicEmail: string
}

export type DraftErrors = Partial<Record<keyof ProfileDraft, string>>

export const emptyDraft: ProfileDraft = {
  firstName: '',
  lastName: '',
  organization: '',
  title: '',
  bio: '',
  interests: [],
  websiteUrl: '',
  linkedinUrl: '',
  publicEmail: '',
}

export function toDraft(profile: AttendeeProfile | null): ProfileDraft {
  if (!profile) return emptyDraft
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    organization: profile.organization ?? '',
    title: profile.title ?? '',
    bio: profile.bio ?? '',
    interests: profile.interests,
    websiteUrl: profile.websiteUrl ?? '',
    linkedinUrl: profile.linkedinUrl ?? '',
    publicEmail: profile.publicEmail ?? '',
  }
}

/** Trims and collapses internal whitespace. */
export const normalizeText = (value: string) => value.replace(/\s+/g, ' ').trim()

/** Normalized, case-insensitively unique interests, in the order given. */
export function normalizeInterests(values: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    const interest = normalizeText(value)
    const key = interest.toLocaleLowerCase()
    if (!interest || seen.has(key)) continue
    seen.add(key)
    result.push(interest)
  }
  return result
}

export function hasInterest(interests: readonly string[], value: string): boolean {
  const key = normalizeText(value).toLocaleLowerCase()
  return interests.some((i) => i.toLocaleLowerCase() === key)
}

const nullable = (value: string) => normalizeText(value) || null

export function toDetails(draft: ProfileDraft): ProfileDetails {
  return {
    firstName: normalizeText(draft.firstName),
    lastName: normalizeText(draft.lastName),
    organization: nullable(draft.organization),
    title: nullable(draft.title),
    // Line breaks are kept in the biography; only the ends are trimmed.
    bio: draft.bio.trim() || null,
    interests: normalizeInterests(draft.interests),
    websiteUrl: draft.websiteUrl.trim() || null,
    linkedinUrl: draft.linkedinUrl.trim() || null,
    publicEmail: draft.publicEmail.trim() || null,
  }
}

/** Absolute http(s) address with a host and no spaces (database rule: private.is_http_url). */
export function isWebAddress(value: string): boolean {
  if (/\s/.test(value)) return false
  try {
    const url = new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.')
  } catch {
    return false
  }
}

export function isLinkedInAddress(value: string): boolean {
  if (!isWebAddress(value)) return false
  const host = new URL(value).hostname.toLowerCase()
  return host === 'linkedin.com' || host.endsWith('.linkedin.com')
}

/** Same shape as the database rule (private.is_email). */
export function isEmailAddress(value: string): boolean {
  return value.length <= profileLimits.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
}

export const profileErrors = {
  firstName: 'Enter your first name.',
  lastName: 'Enter your last name.',
  tooLong: (limit: number) => `Use ${limit} characters or fewer.`,
  website: 'Enter a full web address starting with https://',
  linkedin: 'Enter your LinkedIn profile address, starting with https://www.linkedin.com/',
  email: 'Enter an email address like name@example.org.',
  interestCount: `Choose up to ${profileLimits.interestCount} interests.`,
} as const

export function validateDraft(draft: ProfileDraft): DraftErrors {
  const d = toDetails(draft)
  const errors: DraftErrors = {}
  const max = (key: keyof ProfileDraft, value: string | null, limit: number) => {
    if (!errors[key] && value && value.length > limit) errors[key] = profileErrors.tooLong(limit)
  }
  if (!d.firstName) errors.firstName = profileErrors.firstName
  if (!d.lastName) errors.lastName = profileErrors.lastName
  max('firstName', d.firstName, profileLimits.name)
  max('lastName', d.lastName, profileLimits.name)
  max('organization', d.organization, profileLimits.organization)
  max('title', d.title, profileLimits.title)
  max('bio', d.bio, profileLimits.bio)
  if (d.websiteUrl && !isWebAddress(d.websiteUrl)) errors.websiteUrl = profileErrors.website
  max('websiteUrl', d.websiteUrl, profileLimits.url)
  if (d.linkedinUrl && !isLinkedInAddress(d.linkedinUrl)) errors.linkedinUrl = profileErrors.linkedin
  max('linkedinUrl', d.linkedinUrl, profileLimits.url)
  if (d.publicEmail && !isEmailAddress(d.publicEmail)) errors.publicEmail = profileErrors.email
  if (d.interests.length > profileLimits.interestCount) errors.interests = profileErrors.interestCount
  return errors
}

const detailKeys: readonly ProfileDetailKey[] = [
  'firstName',
  'lastName',
  'organization',
  'title',
  'bio',
  'interests',
  'websiteUrl',
  'linkedinUrl',
  'publicEmail',
]

const same = (a: ProfileDetails[ProfileDetailKey], b: ProfileDetails[ProfileDetailKey]) =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v, i) => v === b[i]) : a === b

/**
 * Fields the person changed relative to the profile the form started from.
 * Only these are written, so fields changed elsewhere meanwhile are never
 * overwritten with older form values.
 */
export function changedDetails(base: AttendeeProfile | null, draft: ProfileDraft): Partial<ProfileDetails> {
  const next = toDetails(draft)
  if (!base) return next
  const before = toDetails(toDraft(base))
  const changes: Partial<ProfileDetails> = {}
  for (const key of detailKeys) {
    if (!same(before[key], next[key])) (changes as Record<string, unknown>)[key] = next[key]
  }
  return changes
}

/** A saved profile that may be published: names present and valid. */
export function isPublishable(profile: AttendeeProfile | null): boolean {
  return Boolean(profile && Object.keys(validateDraft(toDraft(profile))).length === 0)
}

/** Professional fields that become visible to other attendees when the profile is published. */
export function visibleFieldLabels(profile: AttendeeProfile): string[] {
  return [
    'Name',
    profile.title && 'Professional title',
    profile.organization && 'Organization',
    profile.bio && 'Short biography',
    profile.interests.length > 0 && 'Professional interests',
    profile.websiteUrl && 'Website',
    profile.linkedinUrl && 'LinkedIn',
  ].filter((l): l is string => Boolean(l))
}
