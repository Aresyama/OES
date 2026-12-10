export type AuthErrorKind =
  | 'invalid-code'
  | 'rate-limited'
  | 'email-rate-limited'
  | 'captcha'
  | 'offline'
  | 'unavailable'
  | 'network'
  | 'unknown'

export const authErrorCopy: Record<AuthErrorKind, string> = {
  'invalid-code': 'That verification code is invalid or has expired. Please try again or request a new code.',
  'rate-limited': 'Too many sign-in requests have come from this network. Please wait a few minutes and try again, or switch to mobile data.',
  'email-rate-limited':
    'Too many verification emails have been sent recently. Please wait a few minutes before requesting another code. If a code already arrived, you can still use it.',
  captcha: "The security check didn't succeed or has expired. Complete it again, then try once more.",
  offline: "You're offline. Connect to the internet to sign in.",
  unavailable: 'Conference services are temporarily unavailable. Please try again shortly.',
  network: "We couldn't connect to the sign-in service. Check your internet connection and try again.",
  unknown: 'Something went wrong while signing in. Please try again.',
}

interface ErrorLike {
  name?: string
  status?: number
  code?: string
  message?: string
}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/**
 * Maps Supabase Auth errors to user-facing categories. Never exposes raw
 * messages, which can contain server details. A device that reports no
 * connection is "offline"; a server error or an unreachable service while
 * online is "unavailable" (for example a paused or overloaded backend), never
 * a statement about the person's registration.
 */
export function classifyAuthError(error: unknown): AuthErrorKind {
  const e = (error ?? {}) as ErrorLike
  const code = e.code ?? ''
  if (code === 'over_email_send_rate_limit') return 'email-rate-limited'
  if (e.status === 429 || code.startsWith('over_') || code === 'too_many_requests') return 'rate-limited'
  if (code === 'captcha_failed' || /captcha/i.test(e.message ?? '')) return 'captcha'
  const networkFailure =
    e.name === 'AuthRetryableFetchError' || e.status === 0 || (error instanceof TypeError && /fetch|network|load failed/i.test(e.message ?? ''))
  if (networkFailure || (e.status ?? 0) >= 500) {
    if (isOffline()) return 'offline'
    return (e.status ?? 0) >= 500 ? 'unavailable' : 'network'
  }
  if (code === 'otp_expired' || code === 'invalid_credentials' || code === 'mfa_verification_failed' || e.status === 401 || e.status === 403) {
    return 'invalid-code'
  }
  return 'unknown'
}
