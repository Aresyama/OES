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

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

/** WCAG 2.x contrast ratio between two #RRGGBB colors. */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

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
