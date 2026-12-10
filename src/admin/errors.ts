/**
 * Organizer-facing classification of database, Storage and network errors.
 * Machine-readable reasons come from the error HINT set by database functions
 * and triggers (see supabase/migrations, Phase 010).
 */
export type AdminErrorKind =
  | 'conflict'
  | 'stale-preview'
  | 'denied'
  | 'session'
  | 'validation'
  | 'duplicate'
  | 'dependency'
  | 'not-found'
  | 'network'
  | 'unavailable'
  | 'unknown'

export interface AdminError {
  kind: AdminErrorKind
  message: string
  hint: string | null
}

export const CONFLICT_MESSAGE = 'This item was updated by another organizer. Review the latest version before saving your changes.'

const hintMessages: Record<string, string> = {
  conflict: CONFLICT_MESSAGE,
  stale_preview: 'Registrations or the registration source changed after this preview. Review the new preview before importing.',
  session_was_published: 'This session has been published, so it cannot be deleted. Cancel it instead; attendees who saved it keep it in their agenda with a Canceled label.',
  session_in_agendas: 'Attendees have saved this session in their agendas, so it cannot be deleted. Cancel it instead.',
  in_use: 'This item is still used elsewhere (for example by sessions, rooms or speaker assignments). Remove those uses first.',
  published_dependents: 'Published sessions use this item. Unpublish those sessions or move them to another item first.',
  registrant_claimed:
    'This registration has already been claimed by an attendee account, so its email cannot be changed here. See "Exceptional procedures" in the organizer guide.',
  registrant_exists: 'A registration with this email address already exists.',
  asset_not_ready: 'The file has not finished uploading or has not passed the server check. Upload it again, or check it under Settings, Files.',
  validation_required: 'The file has not been checked by the server yet. Upload it again.',
  validation_failed: 'The file did not pass the server check. Choose another file.',
  upload_missing: 'The uploaded file could not be found. Upload it again.',
  upload_mismatch: 'The uploaded file does not match what was expected. Upload it again.',
  too_many_pending: 'There are too many unfinished uploads. Remove unused files and try again.',
  object_exists: 'Remove the stored file first.',
  reason_required: 'Choose a reason for revoking access.',
  already_revoked: 'This registration is already revoked.',
  not_revoked: 'Only revoked registrations can be reinstated.',
  invalid_rows: 'The registration rows are not in the expected format.',
  too_many_rows: 'The file has more rows than allowed (5,000).',
  invalid_approval: 'Only proposed revocations and reinstatements can be approved.',
  source_not_found: 'The registration source no longer exists.',
  not_found: 'This item no longer exists. It may have been removed by another organizer.',
  slug_taken: 'This web address is already used by another conference. Choose a different one.',
  invalid_slug: 'Use lowercase letters, numbers and single hyphens for the web address.',
  invalid_name: 'Enter a conference name (up to 200 characters).',
  invalid_short_name: 'Enter a short name (up to 100 characters).',
  invalid_dates: 'Enter a start date and an end date on or after it, at most 14 days later.',
  invalid_time_zone: 'Choose a valid time zone.',
  rooms_need_venues: 'Rooms can only be copied together with their venues.',
  speaker_not_found: 'This speaker no longer exists in this conference.',
  attendee_not_eligible: 'Choose a verified attendee whose registration is currently eligible for this conference.',
  speaker_already_linked: 'This speaker is already linked to an account. Remove that link first.',
  account_already_linked: 'This attendee is already linked to another speaker. Remove that link first.',
  link_changed: 'The link changed since you opened it. Review the current link and try again.',
  idempotency_mismatch: 'The details changed after this request was sent. Review the details and confirm again.',
  not_authorized:
    'Your account is not authorized to create conferences from this conference. Creation needs a separate grant from the project owner and a verified sign-in.',
}

const constraintMessages: Array<[RegExp, string]> = [
  [/conferences_published_requires_dates/, 'A conference needs start and end dates before it can be published.'],
  [/conferences_date_order|conferences_dates_paired/, 'Enter both dates, with the end date on or after the start date.'],
  [/registration_links/, 'Each registration link needs a label and a web address starting with https:// or http://.'],
  [/announcements_urgent_requires_expiry/, 'Urgent announcements need an expiration or review time.'],
  [/announcements_expiry_after_publication/, 'The expiration must be after the publication time.'],
  [/resources_available_requires_destination/, 'An available resource needs a web link or an uploaded document.'],
  [/sessions_time_order/, 'The end time must be after the start time.'],
  [/venues_coordinates_paired/, 'Enter both latitude and longitude, or neither.'],
  [/is_http_url|_url_check|url/, 'Web addresses must start with https:// or http://.'],
  [/is_email|email/, 'Enter a valid email address.'],
  [/is_hex_color|color/, 'Colors must be six-digit hex values such as #1A2B3C.'],
  [/status_mappings/, 'Status meanings must be Eligible, Proposes revocation or Ignore.'],
]

interface ErrorLike {
  code?: string
  message?: string
  hint?: string | null
  details?: string | null
  name?: string
  status?: number
  statusCode?: string | number
}

function isNetworkError(error: ErrorLike): boolean {
  const text = `${error.name ?? ''} ${error.message ?? ''}`
  return /Failed to fetch|NetworkError|Load failed|network|fetch failed|AbortError|timeout/i.test(text)
}

export function classifyAdminError(raw: unknown): AdminError {
  const error = (typeof raw === 'object' && raw !== null ? raw : { message: String(raw) }) as ErrorLike
  const hint = typeof error.hint === 'string' && error.hint ? error.hint : null
  const message = error.message ?? ''
  const code = error.code ?? ''
  const known = hint ? hintMessages[hint] : undefined

  if (hint === 'conflict' || (code === '40001' && !hint)) return { kind: 'conflict', message: CONFLICT_MESSAGE, hint }
  if (hint === 'stale_preview') return { kind: 'stale-preview', message: hintMessages.stale_preview, hint }
  if (code === 'PGRST301' || code === 'PGRST303' || /JWT expired|invalid JWT/i.test(message)) {
    return { kind: 'session', message: 'Your sign-in has expired. Sign in again and complete verification.', hint }
  }
  if (hint === 'not_authorized') return { kind: 'denied', message: hintMessages.not_authorized, hint }
  if (code === '42501' || Number(error.status) === 403 || /row-level security|permission denied|Unauthorized/i.test(message)) {
    return {
      kind: 'denied',
      message:
        'You do not have administrator access to do this. Your authenticator verification may have expired (it is required again after 8 hours), or your access to this conference may have changed. Reload the page to verify again.',
      hint,
    }
  }
  if (code === 'P0002' || code === 'PGRST116') return { kind: 'not-found', message: known ?? hintMessages.not_found, hint }
  if (code === '23505') return { kind: 'duplicate', message: known ?? 'An item with the same name or date already exists.', hint }
  if (code === '23503') return { kind: 'dependency', message: known ?? hintMessages.in_use, hint }
  if (code.startsWith('22') || code.startsWith('23') || code === '54000' || code === '55000') {
    if (known) return { kind: 'validation', message: known, hint }
    const constraint = constraintMessages.find(([pattern]) => pattern.test(`${message} ${error.details ?? ''}`))
    if (constraint) return { kind: 'validation', message: constraint[1], hint }
    // Messages raised by our own triggers are written for organizers.
    if (!/violates|relation|column|syntax|invalid input/i.test(message) && message) return { kind: 'validation', message, hint }
    return { kind: 'validation', message: 'Some values are not valid. Check the form and try again.', hint }
  }
  if (Number(error.status) >= 500) {
    // The service answered with a server error (for example a paused or overloaded project).
    return { kind: 'unavailable', message: 'Conference services are temporarily unavailable. Please try again shortly. Your changes have not been lost on this page.', hint }
  }
  if (isNetworkError(error)) {
    return { kind: 'network', message: "We couldn't reach the server. Check your connection; your changes have not been lost on this page.", hint }
  }
  return { kind: 'unknown', message: known ?? 'Something went wrong. Your changes were not confirmed by the server. Try again.', hint }
}
