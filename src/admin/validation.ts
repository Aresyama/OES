/** Client-side checks that mirror database constraints, for immediate, accessible feedback. */

export function isHttpUrl(value: string): boolean {
  if (value.length > 2048 || /\s/.test(value)) return false
  try {
    const url = new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') && Boolean(url.hostname)
  } catch {
    return false
  }
}

export const isEmail = (value: string) => value.length <= 320 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
export const isHexColor = (value: string) => /^#[0-9A-Fa-f]{6}$/.test(value)
export const isIsoDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))

export const fieldMessages = {
  required: 'This field is required.',
  url: 'Enter a web address starting with https:// or http://.',
  email: 'Enter a valid email address, such as name@example.org.',
  color: 'Enter a six-digit hex color, such as #1A2B3C.',
  date: 'Enter a valid date.',
  number: 'Enter a number.',
  tooLong: (max: number) => `Use at most ${max.toLocaleString('en-US')} characters.`,
} as const

/** Removes surrounding whitespace; empty strings become null. */
export function optionalText(value: string): string | null {
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}
