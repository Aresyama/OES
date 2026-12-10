import { describe, expect, it } from 'vitest'
import { resolveAppMode } from '../config/appMode'
import { authErrorCopy, classifyAuthError } from './authErrors'
import { isValidCode, isValidEmail, normalizeCode, normalizeEmail } from './email'

describe('email handling', () => {
  it('normalizes conservatively: trim and lower-case only', () => {
    expect(normalizeEmail('  Jane.Doe+Summit@Example.ORG ')).toBe('jane.doe+summit@example.org')
    expect(normalizeEmail('j.a.n.e@gmail.com')).toBe('j.a.n.e@gmail.com')
  })

  it('validates email format', () => {
    expect(isValidEmail('person@example.test')).toBe(true)
    expect(isValidEmail(' Person@Example.test ')).toBe(true)
    for (const bad of ['', 'person', 'person@', '@example.test', 'per son@example.test', 'person@example']) {
      expect(isValidEmail(bad)).toBe(false)
    }
  })

  it('accepts pasted six-digit codes with spaces or dashes', () => {
    expect(normalizeCode('123 456')).toBe('123456')
    expect(isValidCode('123-456')).toBe(true)
    expect(isValidCode('12345')).toBe(false)
    expect(isValidCode('12345a')).toBe(false)
  })
})

describe('auth error classification', () => {
  it('maps Supabase errors to user-facing categories without exposing messages', () => {
    expect(classifyAuthError({ status: 403, code: 'otp_expired', message: 'Token has expired or is invalid' })).toBe('invalid-code')
    expect(classifyAuthError({ status: 429, code: 'over_email_send_rate_limit' })).toBe('email-rate-limited')
    expect(classifyAuthError({ status: 429, code: 'over_request_rate_limit' })).toBe('rate-limited')
    expect(classifyAuthError({ status: 400, code: 'captcha_failed', message: 'captcha protection: request disallowed' })).toBe('captcha')
    expect(classifyAuthError({ status: 503, code: 'unexpected_failure' })).toBe('unavailable')
    expect(classifyAuthError({ status: 400, code: 'over_request_rate_limit' })).toBe('rate-limited')
    expect(classifyAuthError({ name: 'AuthRetryableFetchError', status: 0 })).toBe('network')
    expect(classifyAuthError(new TypeError('Failed to fetch'))).toBe('network')
    expect(classifyAuthError({ status: 422, code: 'mfa_verification_failed' })).toBe('invalid-code')
    expect(classifyAuthError({ status: 400, code: 'validation_failed' })).toBe('unknown')
  })

  it('distinguishes an offline device from an unreachable service', () => {
    const online = Object.getOwnPropertyDescriptor(window.navigator, 'onLine')
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false })
    expect(classifyAuthError({ name: 'AuthRetryableFetchError', status: 0 })).toBe('offline')
    expect(authErrorCopy.offline).toBe("You're offline. Connect to the internet to sign in.")
    if (online) Object.defineProperty(window.navigator, 'onLine', online)
    else delete (window.navigator as { onLine?: boolean }).onLine
    expect(authErrorCopy.unavailable).toBe('Conference services are temporarily unavailable. Please try again shortly.')
  })

  it('uses the specified copy', () => {
    expect(authErrorCopy['invalid-code']).toBe(
      'That verification code is invalid or has expired. Please try again or request a new code.',
    )
    expect(authErrorCopy['rate-limited']).toBe(
      'Too many sign-in requests have come from this network. Please wait a few minutes and try again, or switch to mobile data.',
    )
    expect(authErrorCopy.network).toBe(
      "We couldn't connect to the sign-in service. Check your internet connection and try again.",
    )
  })
})

describe('app mode', () => {
  it('is explicit when configured and otherwise prototype only on the dev server', () => {
    expect(resolveAppMode('live', true)).toBe('live')
    expect(resolveAppMode('prototype', false)).toBe('prototype')
    expect(resolveAppMode(undefined, true)).toBe('prototype')
    expect(resolveAppMode(undefined, false)).toBe('live')
    expect(resolveAppMode('anything-else', false)).toBe('live')
  })
})
