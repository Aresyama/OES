import type { ReuseOptions } from './api'
import type { AdminAssignment } from './context'
import { isValidTimeZone } from './zonedTime'

/** Plain-language consequences of each publication change (shown before confirming). */
export const lifecycleCopy = {
  published: {
    title: 'Publish the conference?',
    confirm: 'Publish',
    consequences: [
      'The conference and every item you have published become visible to everyone at its web address.',
      'Draft items stay hidden until you publish each one.',
      'Registered attendees can sign in, save sessions to their agenda and, if the directory is open, use the attendee directory.',
    ],
  },
  draft: {
    title: 'Return the conference to draft?',
    confirm: 'Return to draft',
    consequences: [
      'The conference and all of its content are hidden from visitors and attendees until you publish it again.',
      'Nothing is deleted. Attendee profiles, saved agendas, registrations and files are kept.',
      'Attendees can still remove their own profile and data from their account page.',
    ],
  },
  archived: {
    title: 'Archive the conference?',
    confirm: 'Archive',
    consequences: [
      'The conference is hidden from visitors and attendees, like a draft, and is marked as finished.',
      'Nothing is deleted: sessions, files, registrations, profiles and agendas are kept. Other conferences are not affected.',
      'Administrators keep access here and can return it to draft or publish it again.',
      'Attendees can still remove their own profile and data from their account page.',
    ],
  },
} as const

export type LifecycleStatus = keyof typeof lifecycleCopy

export const directoryCopy = {
  closedNotice: 'The attendee directory is currently closed for this conference.',
  close: {
    title: 'Close the attendee directory?',
    confirm: 'Close directory',
    consequences: [
      'Attendees can no longer browse the directory or open attendee profiles. This is enforced by the database.',
      'The conference stays published. Schedules, saved agendas and resources remain available.',
      'Attendees keep their directory and email-sharing choices, and can still change or delete their own profile.',
    ],
  },
  open: {
    title: 'Reopen the attendee directory?',
    confirm: 'Reopen directory',
    consequences: [
      'Verified attendees can browse the directory again.',
      'Only attendees who still choose to be listed appear. Nobody is listed, and no email is shared, without their own choice.',
    ],
  },
} as const

export const defaultReuseOptions: ReuseOptions = {
  brand_colors: true,
  session_types: true,
  tracks: true,
  venues: false,
  rooms: false,
  information: false,
}

/** Never copied to a new conference (shown on the review step). */
export const notCopied = [
  'Sessions and session times',
  'Speakers and speaker assignments',
  'Sponsors, announcements and resources',
  'Registration and evaluation links',
  'Registrations, registration sources, status meanings and import history',
  'Attendee access, profiles, directory listings and saved agendas',
  'Administrator assignments (only you are assigned to the new conference)',
  'Activity history',
  'Logo and other uploaded files (upload them again for the new conference)',
] as const

export interface NextConferenceDraft {
  sourceConferenceId: string
  name: string
  shortName: string
  slug: string
  startDate: string
  endDate: string
  timeZone: string
}

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const MAX_CONFERENCE_DAYS = 14

const dayNumber = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000

/** Number of conference days the dates produce (0 when invalid). */
export function conferenceDayCount(startDate: string, endDate: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return 0
  const days = dayNumber(endDate) - dayNumber(startDate) + 1
  return days >= 1 ? days : 0
}

/** Client-side checks mirroring create_next_conference (the database checks again). */
export function validateNextConference(draft: NextConferenceDraft): Partial<Record<keyof NextConferenceDraft, string>> {
  const errors: Partial<Record<keyof NextConferenceDraft, string>> = {}
  if (!draft.sourceConferenceId) errors.sourceConferenceId = 'Choose the conference to start from.'
  const name = draft.name.trim()
  if (!name) errors.name = 'Enter the new conference name.'
  else if (name.length > 200) errors.name = 'Use at most 200 characters.'
  const short = draft.shortName.trim()
  if (!short) errors.shortName = 'Enter a short name.'
  else if (short.length > 100) errors.shortName = 'Use at most 100 characters.'
  const slug = draft.slug.trim()
  if (!slug) errors.slug = 'Enter a web address.'
  else if (slug.length > 64 || !SLUG_PATTERN.test(slug)) errors.slug = 'Use lowercase letters, numbers and single hyphens, such as conference-2028.'
  if (!draft.startDate) errors.startDate = 'Enter the start date.'
  if (!draft.endDate) errors.endDate = 'Enter the end date.'
  else if (draft.startDate) {
    const days = conferenceDayCount(draft.startDate, draft.endDate)
    if (days === 0) errors.endDate = 'The end date must be on or after the start date.'
    else if (days > MAX_CONFERENCE_DAYS) errors.endDate = `A conference can last at most ${MAX_CONFERENCE_DAYS} days.`
  }
  if (!isValidTimeZone(draft.timeZone)) errors.timeZone = 'Choose a valid time zone.'
  return errors
}

/** Suggests a web address from a short name, for the organizer to review. */
export function suggestSlug(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '')
}

/** Newest first; conferences without dates (to be announced) first, then by name. */
export function sortAssignments(list: AdminAssignment[]): AdminAssignment[] {
  return [...list].sort(
    (a, b) => (b.startDate ?? '9999').localeCompare(a.startDate ?? '9999') || (a.name ?? '').localeCompare(b.name ?? ''),
  )
}
