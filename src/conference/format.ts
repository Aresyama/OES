import type { ConferenceConfig } from './types'

export const DATES_TBA = 'Dates to be announced'

function parseIsoDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day, 12))
}

/** Human-readable date range, or a "to be announced" label when unset. */
export function formatConferenceDates(
  conference: Pick<ConferenceConfig, 'startDate' | 'endDate'>,
  locale = 'en-US',
): string {
  const { startDate, endDate } = conference
  if (!startDate) return DATES_TBA
  const formatter = new Intl.DateTimeFormat(locale, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const start = parseIsoDate(startDate)
  if (!endDate || endDate === startDate) return formatter.format(start)
  return formatter.formatRange(start, parseIsoDate(endDate))
}
