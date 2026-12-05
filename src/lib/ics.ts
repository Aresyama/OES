/**
 * Minimal RFC 5545 calendar generation. Times are written in UTC (Z), which
 * calendar apps convert to the viewer's local time, so no VTIMEZONE is needed.
 */

export interface CalendarEvent {
  uid: string
  title: string
  startsAt: string
  endsAt: string
  description?: string | null
  location?: string | null
  url?: string | null
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
}

export function formatIcsDate(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

/** Folds content lines longer than 75 octets (RFC 5545 section 3.1). */
export function foldLine(line: string): string {
  const encoder = new TextEncoder()
  if (encoder.encode(line).length <= 75) return line
  const parts: string[] = []
  let current = ''
  let limit = 75
  for (const char of line) {
    if (encoder.encode(current + char).length > limit) {
      parts.push(current)
      current = char
      limit = 74
    } else {
      current += char
    }
  }
  parts.push(current)
  return parts.join('\r\n ')
}

export function buildCalendar(events: readonly CalendarEvent[], options: { name: string; now?: Date }): string {
  const stamp = formatIcsDate(options.now ?? new Date())
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MeetCairn//Conference Companion//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(options.name)}`,
  ]
  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${formatIcsDate(event.startsAt)}`,
      `DTEND:${formatIcsDate(event.endsAt)}`,
      `SUMMARY:${escapeIcsText(event.title)}`,
    )
    if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`)
    if (event.location) lines.push(`LOCATION:${escapeIcsText(event.location)}`)
    if (event.url) lines.push(`URL:${event.url}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

/** Stable, globally unique event identifier. */
export function eventUid(conferenceSlug: string, sessionId: string): string {
  const safe = (value: string) => value.toLowerCase().replace(/[^a-z0-9-]/g, '-')
  return `${safe(sessionId)}@${safe(conferenceSlug)}.conferenceapp`
}

export function downloadCalendar(filename: string, ics: string): boolean {
  if (typeof URL.createObjectURL !== 'function') return false
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
