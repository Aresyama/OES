import { timeZoneOffsetMinutes } from '../lib/time'

/**
 * Conference-local date and time handling for administrators. All times are
 * entered and shown in the conference's IANA time zone, never the device's.
 */

const pad = (n: number) => String(n).padStart(2, '0')

function wallClock(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(instant)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` }
}

export type LocalTimeResult =
  | { status: 'ok'; instant: Date }
  /** The clock repeats (end of daylight saving time): two instants match. */
  | { status: 'ambiguous'; instants: [Date, Date] }
  /** The clock skips this time (start of daylight saving time). */
  | { status: 'nonexistent' }
  | { status: 'invalid' }

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/** Every instant at which the given wall-clock time occurs in the time zone. */
export function resolveLocalTime(date: string, time: string, timeZone: string): LocalTimeResult {
  if (!DATE.test(date) || !TIME.test(time)) return { status: 'invalid' }
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const asUtc = Date.UTC(y, m - 1, d, hh, mm)
  if (Number.isNaN(asUtc) || new Date(asUtc).getUTCDate() !== d) return { status: 'invalid' }
  // Candidate offsets: those in effect a day before and a day after.
  const offsets = new Set([
    timeZoneOffsetMinutes(new Date(asUtc - 86_400_000), timeZone),
    timeZoneOffsetMinutes(new Date(asUtc), timeZone),
    timeZoneOffsetMinutes(new Date(asUtc + 86_400_000), timeZone),
  ])
  const matches = [...offsets]
    .map((offset) => new Date(asUtc - offset * 60_000))
    .filter((instant) => {
      const wall = wallClock(instant, timeZone)
      return wall.date === date && wall.time === time
    })
    .sort((a, b) => a.getTime() - b.getTime())
  const unique = matches.filter((m, i) => i === 0 || m.getTime() !== matches[i - 1].getTime())
  if (unique.length === 0) return { status: 'nonexistent' }
  if (unique.length === 1) return { status: 'ok', instant: unique[0] }
  return { status: 'ambiguous', instants: [unique[0], unique[1]] }
}

/** Conference-local date (YYYY-MM-DD) and time (HH:MM) of an instant. */
export function toLocalParts(iso: string | Date, timeZone: string): { date: string; time: string } {
  return wallClock(typeof iso === 'string' ? new Date(iso) : iso, timeZone)
}

/** Short UTC offset label for an instant, e.g. "UTC−07:00". */
export function offsetLabel(instant: Date, timeZone: string): string {
  const offset = timeZoneOffsetMinutes(instant, timeZone)
  const sign = offset < 0 ? '−' : '+'
  const abs = Math.abs(offset)
  return `UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}

export function isValidTimeZone(value: string): boolean {
  if (!value || !/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(value)) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export function supportedTimeZones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
  try {
    return intl.supportedValuesOf?.('timeZone') ?? []
  } catch {
    return []
  }
}

/** One instant for a wall-clock time, or an organizer-facing reason it is not usable. */
export function localInstant(date: string, time: string, timeZone: string): { iso: string } | { error: string } {
  const result = resolveLocalTime(date, time, timeZone)
  if (result.status === 'ok') return { iso: result.instant.toISOString() }
  if (result.status === 'ambiguous') {
    return { error: `${time} on ${date} happens twice when daylight saving time ends. Choose a time outside that hour.` }
  }
  if (result.status === 'nonexistent') {
    return { error: `${time} on ${date} does not exist because clocks move forward for daylight saving time. Choose another time.` }
  }
  return { error: 'Enter a valid date and time.' }
}
