export const ADMIN_IDLE_LIMIT_MS = 30 * 60 * 1000
export const ADMIN_IDLE_WARNING_MS = 2 * 60 * 1000
export const ADMIN_MFA_MAX_AGE_MS = 8 * 60 * 60 * 1000
export const ADMIN_MFA_WARNING_MS = 10 * 60 * 1000
export const ADMIN_ACTIVITY_KEY = 'conferenceapp:admin:last-activity'

export const adminSessionCopy = {
  idleTitle: 'Administration locked',
  idleText: 'For security, administration locks after 30 minutes without activity. Enter a current code from your authenticator app to continue. Unsaved changes on this page are kept.',
  expiredTitle: 'Verify again to continue',
  expiredText: 'Administrator verification lasts at most 8 hours. Enter a current code from your authenticator app to continue. Unsaved changes on this page are kept.',
  idleWarning: 'For security, administration will lock in 2 minutes without activity.',
  stay: 'Stay in administration',
  expiryWarning: 'Your administrator verification expires in less than 10 minutes. Verify now to avoid interruption.',
  verifyNow: 'Verify now',
  signOut: 'Sign out instead',
} as const
