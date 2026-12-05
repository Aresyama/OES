import type { AccessState } from '../access/conferenceAccessContext'

/** User-facing copy for sign-in, conference access and administrator MFA (from the Phase 005 specification). */

export const accessCopy = {
  verifiedTitle: "You're signed in.",
  verifiedText: 'Your conference registration has been verified.',
  unmatchedTitle: "We couldn't match your conference registration.",
  unmatchedText:
    'To access your personal agenda and the attendee directory, sign in using the email address you used to register for this conference.',
  unmatchedRecent: 'If you recently registered, your registration may not have been imported yet.',
  tryAgain: 'Try again',
  differentEmail: 'Use a different email address',
  registrationInfo: 'View registration information',
  continueBrowsing: 'Continue browsing',
  unavailableTitle: 'Attendee sign-in is not available for this conference',
  unavailableText: 'You can continue browsing the public conference information.',
  errorTitle: "We couldn't check your conference registration",
  errorText: "We couldn't connect to the sign-in service. Check your internet connection and try again.",
  checking: 'Checking your conference registration',
} as const

export const accessStatusLabel: Record<AccessState, string> = {
  guest: 'Guest',
  checking: 'Checking registration…',
  eligible: 'Registration verified',
  'not-matched': 'Registration not matched',
  'unverified-email': 'Registration not matched',
  unavailable: 'Attendee access not available',
  error: 'Registration check failed',
}

export const mfaCopy = {
  codeLabel: 'Authenticator code',
  invalidFormat: 'Enter the six-digit code from your authenticator app.',
  invalidCode: 'That code is incorrect or has expired. Enter the current code from your authenticator app.',
  rateLimited: 'Too many attempts. Please wait a moment and try again.',
  network: "We couldn't connect to the sign-in service. Check your internet connection and try again.",
  unknown: 'Verification could not be completed. Please try again.',
  verify: 'Verify',
  enrollIntro:
    'Administrator access requires a second sign-in step with an authenticator app, such as Google Authenticator, Microsoft Authenticator, 1Password or Authy.',
  startEnroll: 'Set up authenticator app',
  scanQr: 'Scan this QR code with your authenticator app, then enter the six-digit code it shows.',
  manualSetup: "Can't scan the code? Enter this setup key in your authenticator app instead:",
  challengeIntro: 'Enter the six-digit code from your authenticator app to continue.',
} as const

export const adminCopy = {
  signInRequired: 'Sign-in required',
  signInText: 'Sign in to continue to conference administration.',
  deniedTitle: 'Access denied',
  deniedText: 'This account does not have administrator access.',
  verifyTitle: 'Additional verification required',
  authorizedTitle: 'Conference administration',
  authorizedText:
    'Your administrator access has been verified. Conference management features will be available in a subsequent development phase.',
} as const
