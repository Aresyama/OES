import { formatCalendarDate } from '../lib/time'
import type { ConferenceDay } from './types'

/** "Day 2 · Wednesday, October 6, 2027" style label. */
export function dayLabel(day: ConferenceDay, days: readonly ConferenceDay[], style: 'long' | 'medium' | 'short' = 'long'): string {
  const number = days.findIndex((d) => d.id === day.id) + 1
  return `Day ${number} · ${formatCalendarDate(day.date, style)}`
}

export function sampleDateRange(days: readonly ConferenceDay[]): string | null {
  if (days.length === 0) return null
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  const first = formatCalendarDate(sorted[0].date, 'long')
  if (sorted.length === 1) return first
  return `${first} to ${formatCalendarDate(sorted[sorted.length - 1].date, 'long')}`
}
