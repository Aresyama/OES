import type { Speaker } from '../data/types'
import { profileLimits, type ProfileDraft } from '../profile/profileFields'

export type CopyField = 'firstName' | 'lastName' | 'organization' | 'title' | 'bio' | 'websiteUrl' | 'linkedinUrl'

export const copyFieldLabels: Record<CopyField, string> = {
  firstName: 'First name',
  lastName: 'Last name',
  organization: 'Organization',
  title: 'Professional title',
  bio: 'Biography',
  websiteUrl: 'Website',
  linkedinUrl: 'LinkedIn',
}

export interface CopyProposal {
  field: CopyField
  value: string
  /** The draft already has a different value that this would replace. */
  replaces: string | null
  /** The speaker value was shortened to fit the attendee profile limit. */
  shortened: boolean
}

/** Shortens at a word boundary when possible. */
function fit(value: string, max: number): { value: string; shortened: boolean } {
  if (value.length <= max) return { value, shortened: false }
  const cut = value.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return { value: (space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd(), shortened: true }
}

const isHttpUrl = (value: string | null): value is string => Boolean(value && /^https?:\/\/\S+$/i.test(value))

/**
 * Approved published speaker fields mapped onto attendee profile draft
 * fields, within the attendee profile limits. Never includes emails,
 * consent, photographs or anything not published.
 */
export function speakerCopyProposals(speaker: Speaker, draft: ProfileDraft): CopyProposal[] {
  const [first, ...rest] = speaker.name.trim().split(/\s+/)
  const values: Array<[CopyField, string | null, number]> = [
    ['firstName', speaker.firstName ?? first ?? null, profileLimits.name],
    ['lastName', speaker.lastName ?? (rest.join(' ') || null), profileLimits.name],
    ['organization', speaker.organization, profileLimits.organization],
    ['title', speaker.title, profileLimits.title],
    ['bio', speaker.bio, profileLimits.bio],
    ['websiteUrl', isHttpUrl(speaker.websiteUrl) && speaker.websiteUrl.length <= profileLimits.url ? speaker.websiteUrl : null, profileLimits.url],
    ['linkedinUrl', isHttpUrl(speaker.linkedinUrl) && speaker.linkedinUrl.length <= profileLimits.url ? speaker.linkedinUrl : null, profileLimits.url],
  ]
  return values.flatMap(([field, raw, max]) => {
    const text = field === 'bio' ? (raw ?? '').trim() : (raw ?? '').replace(/\s+/g, ' ').trim()
    if (!text) return []
    const { value, shortened } = fit(text, max)
    const current = draft[field].trim()
    if (current === value) return []
    return [{ field, value, replaces: current ? draft[field] : null, shortened }]
  })
}
