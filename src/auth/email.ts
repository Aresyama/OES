/**
 * Conservative normalization matching conference_registrants.normalized_email:
 * trim and lower-case only. No Gmail dot removal, no plus-address stripping.
 */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

// Practical check matching private.is_email: one @, no spaces, a dot in the domain.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(value: string): boolean {
  const email = normalizeEmail(value)
  return email.length <= 254 && EMAIL_PATTERN.test(email)
}

/** Six-digit code; spaces and dashes from pasted codes are ignored. */
export function normalizeCode(value: string): string {
  return value.replace(/[\s-]/g, '')
}

export function isValidCode(value: string): boolean {
  return /^\d{6}$/.test(normalizeCode(value))
}
