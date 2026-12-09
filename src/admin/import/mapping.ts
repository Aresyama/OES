import { resolveLocalTime } from '../zonedTime'
import type { ImportRowInput } from '../api'
import { isBlankRow, type ParsedSheet } from './sheet'

/** What a source column means. Phone and anything unmapped are never sent to the server. */
export type ColumnRole = 'email' | 'full_name' | 'status' | 'registered_at' | 'ignore'

export const columnRoleLabels: Record<ColumnRole, string> = {
  email: 'Email (registration identity)',
  full_name: 'Full name',
  status: 'Registration status',
  registered_at: 'Registration date and time',
  ignore: 'Ignore this column',
}

/** Headings observed in the registration system's participant export, plus common variants. */
const knownHeadings: Record<string, ColumnRole> = {
  'full name': 'full_name',
  name: 'full_name',
  'registrant name': 'full_name',
  'participant name': 'full_name',
  email: 'email',
  'e-mail': 'email',
  'email address': 'email',
  'registration date/time': 'registered_at',
  'registration date': 'registered_at',
  'registration date and time': 'registered_at',
  phone: 'ignore',
  'phone number': 'ignore',
  status: 'status',
  'registration status': 'status',
}

/** Worksheet name used by the observed participant export. */
export const PREFERRED_SHEET = 'Event_Participants'

export const normalizeHeading = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ')

export interface ColumnMapping {
  headerRow: number
  headings: string[]
  roles: ColumnRole[]
}

export function detectMapping(sheet: ParsedSheet): ColumnMapping | null {
  const header = sheet.rows.find((r) => !isBlankRow(r.cells))
  if (!header) return null
  const headings = header.cells.map((c) => c.trim())
  const seen = new Set<ColumnRole>()
  const roles = headings.map((h): ColumnRole => {
    const role = knownHeadings[normalizeHeading(h)] ?? 'ignore'
    // Never map two columns to the same meaning automatically.
    if (role !== 'ignore' && seen.has(role)) return 'ignore'
    seen.add(role)
    return role
  })
  return { headerRow: header.number, headings, roles }
}

export function mappingProblems(mapping: ColumnMapping): string[] {
  const count = (role: ColumnRole) => mapping.roles.filter((r) => r === role).length
  const problems: string[] = []
  if (count('email') === 0) problems.push('Choose which column holds the registration email.')
  for (const role of ['email', 'full_name', 'status', 'registered_at'] as const) {
    if (count(role) > 1) problems.push(`Only one column can be "${columnRoleLabels[role]}".`)
  }
  return problems
}

export interface ExtractedRows {
  rows: ImportRowInput[]
  /** Distinct status values (as written) with row counts. */
  statuses: Array<{ value: string; count: number }>
  /** Registration times that could not be interpreted and were left out. */
  unreadableTimes: number
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Interprets a registration date/time cell in the conference time zone:
 * spreadsheet serial numbers, ISO dates, and M/D/YYYY h:mm [AM|PM].
 * Returns null when the value cannot be interpreted unambiguously.
 */
export function parseRegistrationTime(value: string, timeZone: string): string | null {
  const v = value.trim()
  if (!v) return null
  let y: number, mo: number, d: number, h = 0, mi = 0
  let m: RegExpExecArray | null
  if (/^\d+(\.\d+)?$/.test(v)) {
    const serial = Number(v)
    if (serial < 20000 || serial > 80000) return null
    const ms = Math.round((serial - 25569) * 86_400_000)
    const date = new Date(ms)
    y = date.getUTCFullYear(); mo = date.getUTCMonth() + 1; d = date.getUTCDate(); h = date.getUTCHours(); mi = date.getUTCMinutes()
  } else if ((m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2}))?/.exec(v))) {
    y = +m[1]; mo = +m[2]; d = +m[3]; h = +(m[4] ?? 0); mi = +(m[5] ?? 0)
  } else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?)?$/.exec(v))) {
    mo = +m[1]; d = +m[2]; y = +m[3]; h = +(m[4] ?? 0); mi = +(m[5] ?? 0)
    const ampm = m[6]?.toLowerCase()
    if (ampm) {
      if (h < 1 || h > 12) return null
      h = (h % 12) + (ampm === 'pm' ? 12 : 0)
    }
  } else return null
  const local = resolveLocalTime(`${y}-${pad(mo)}-${pad(d)}`, `${pad(h)}:${pad(mi)}`, timeZone)
  return local.status === 'ok' ? local.instant.toISOString() : null
}

export function extractRows(
  sheet: ParsedSheet,
  mapping: ColumnMapping,
  options: { useRegisteredAt: boolean; timeZone: string },
): ExtractedRows {
  const col = (role: ColumnRole) => mapping.roles.indexOf(role)
  const emailCol = col('email')
  const nameCol = col('full_name')
  const statusCol = col('status')
  const timeCol = col('registered_at')
  const statusCounts = new Map<string, number>()
  let unreadableTimes = 0
  const rows: ImportRowInput[] = []
  for (const r of sheet.rows) {
    if (r.number <= mapping.headerRow || isBlankRow(r.cells)) continue
    const cell = (i: number) => (i >= 0 ? (r.cells[i] ?? '').trim() : '')
    const status = statusCol >= 0 ? cell(statusCol) || null : null
    if (status) statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1)
    let registeredAt: string | null = null
    if (options.useRegisteredAt && timeCol >= 0 && cell(timeCol)) {
      registeredAt = parseRegistrationTime(cell(timeCol), options.timeZone)
      if (!registeredAt) unreadableTimes += 1
    }
    // Only these permitted fields leave the browser.
    rows.push({ row: r.number, email: cell(emailCol), full_name: cell(nameCol) || null, status, registered_at: registeredAt })
  }
  const statuses = [...statusCounts.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count)
  return { rows, statuses, unreadableTimes }
}

export const statusKey = (value: string) => value.trim().toLowerCase()
