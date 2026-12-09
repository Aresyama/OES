import type { ConferenceRow, InformationRow, ProgramData, ResourceRow } from './api'
import { isValidTimeZone } from './zonedTime'

export type ReadinessLevel = 'ok' | 'required' | 'warning'

export interface ReadinessItem {
  id: string
  label: string
  level: ReadinessLevel
  detail: string
  /** Admin section where it can be fixed. */
  section: 'settings' | 'schedule' | 'locations' | 'info' | 'resources'
}

const has = (value: string | null | undefined) => Boolean(value && value.trim())

const mentions = (items: InformationRow[], pattern: RegExp) =>
  items.some((i) => i.status === 'published' && (pattern.test(i.category ?? '') || pattern.test(i.title)))

/**
 * Publication readiness. "required" items block publishing the conference
 * (the database enforces the same rule); "warning" items are operational
 * reminders and never block partial publication.
 */
export function readinessChecks(
  conference: ConferenceRow,
  program: ProgramData,
  info: InformationRow[],
  resources: ResourceRow[],
): ReadinessItem[] {
  const datesOk = Boolean(conference.start_date && conference.end_date && conference.end_date >= conference.start_date)
  const publishedDays = program.days.filter((d) => d.status === 'published')
  const publishedSessions = program.sessions.filter((s) => s.status === 'published')
  const links = Array.isArray(conference.registration_links) ? conference.registration_links : []
  const item = (id: string, label: string, ok: boolean, level: Exclude<ReadinessLevel, 'ok'>, detail: string, section: ReadinessItem['section']): ReadinessItem => ({
    id,
    label,
    level: ok ? 'ok' : level,
    detail,
    section,
  })
  return [
    item('dates', 'Conference dates', datesOk, 'required', datesOk ? 'Start and end dates are set.' : 'Set the start and end dates before publishing.', 'settings'),
    item('timezone', 'Time zone', isValidTimeZone(conference.time_zone), 'required', `Times are shown in ${conference.time_zone}.`, 'settings'),
    item('days', 'Conference days', publishedDays.length > 0, 'warning', `${publishedDays.length} published day(s).`, 'schedule'),
    item('sessions', 'Published sessions', publishedSessions.length > 0, 'warning', `${publishedSessions.length} published session(s).`, 'schedule'),
    item('registration', 'Registration links', has(conference.registration_url) || links.length > 0, 'warning', 'Attendees need a way to register.', 'settings'),
    item('welcome', 'Welcome message', has(conference.welcome_message), 'warning', 'Shown on the home page.', 'settings'),
    item('contact', 'Organizer contact', has(conference.contact_email) || has(conference.contact_name), 'warning', 'Shown in Help.', 'settings'),
    item('branding', 'Branding', Boolean(conference.logo_asset_id || conference.logo_url) && has(conference.primary_color), 'warning', 'Logo and brand colors.', 'settings'),
    item('venues', 'Venue information', program.venues.some((v) => v.status === 'published'), 'warning', 'At least one published venue or location.', 'locations'),
    item('accessibility', 'Accessibility information', mentions(info, /accessib/i) || program.venues.some((v) => has(v.accessibility_notes)), 'warning', 'Published accessibility details.', 'info'),
    item('arrival', 'Arrival instructions', mentions(info, /(arriv|check-in|check in|parking|transport|registration)/i), 'warning', 'Check-in, parking or transportation information.', 'info'),
    item('resources', 'Resources', resources.some((r) => r.status === 'published'), 'warning', 'At least one published resource.', 'resources'),
    item('evaluation', 'Evaluation link', has(conference.evaluation_url) || resources.some((r) => r.kind === 'evaluation' && r.status === 'published'), 'warning', 'Conference evaluation link.', 'settings'),
  ]
}
