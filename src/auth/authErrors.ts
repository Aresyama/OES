export type AuthErrorKind = 'invalid-code' | 'rate-limited' | 'network' | 'unknown'

export const authErrorCopy: Record<AuthErrorKind, string> = {
  'invalid-code': 'That verification code is invalid or has expired. Please try again or request a new code.',
  'rate-limited': 'Too many verification requests have been made. Please wait before requesting another code.',
  network: "We couldn't connect to the sign-in service. Check your internet connection and try again.",
  unknown: 'Something went wrong while signing in. Please try again.',
}

interface ErrorLike {
  name?: string
  status?: number
  code?: string
  message?: string
}

/**
 * Maps Supabase Auth errors to user-facing categories. Never exposes raw
 * messages, which can contain server details.
 */
export function classifyAuthError(error: unknown): AuthErrorKind {
  const e = (error ?? {}) as ErrorLike
  const code = e.code ?? ''
  if (e.status === 429 || code.startsWith('over_') || code === 'too_many_requests') return 'rate-limited'
  if (
    e.name === 'AuthRetryableFetchError' ||
    e.status === 0 ||
    (error instanceof TypeError && /fetch|network/i.test(e.message ?? ''))
  ) {
    return 'network'
  }
  if (code === 'otp_expired' || code === 'invalid_credentials' || code === 'mfa_verification_failed' || e.status === 401 || e.status === 403) {
    return 'invalid-code'
  }
  return 'unknown'
}
