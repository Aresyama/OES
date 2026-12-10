/**
 * Platform-appropriate installation guidance. Instructions follow current
 * vendor documentation (Apple iPhone User Guide for iOS 26, Google Chrome
 * Help "Use web apps"); see docs/PWA.md. Detection only selects which
 * instructions to show; it never enables an action the browser lacks.
 */
export type InstallPlatform = 'ios-safari' | 'ios-other' | 'android' | 'desktop-chromium' | 'desktop-safari' | 'other'

export function detectInstallPlatform(userAgent: string, maxTouchPoints = 0): InstallPlatform {
  const ua = userAgent
  // iPadOS reports a Mac user agent; touch support tells them apart.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? 'ios-other' : 'ios-safari'
  if (/Android/.test(ua)) return 'android'
  if (/Edg\/|Chrome\/|Chromium\//.test(ua) && !/OPR\//.test(ua)) return 'desktop-chromium'
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Firefox/.test(ua)) return 'desktop-safari'
  return 'other'
}

export interface InstallInstructions {
  heading: string
  steps: readonly string[]
  note?: string
}

export const installInstructions: Record<InstallPlatform, InstallInstructions> = {
  'ios-safari': {
    heading: 'iPhone and iPad (Safari)',
    steps: [
      'Tap the More button (three dots) next to the address bar, then tap Share. With some tab layouts the Share button is shown directly.',
      'Scroll down and tap Add to Home Screen.',
      'Keep Open as Web App turned on, then tap Add.',
    ],
    note: 'If Add to Home Screen is missing, scroll to the bottom of the Share menu, tap Edit Actions and add it.',
  },
  'ios-other': {
    heading: 'iPhone and iPad',
    steps: [
      "Open your browser's Share menu.",
      'Tap Add to Home Screen, then tap Add.',
    ],
    note: 'If your browser does not offer Add to Home Screen, open this page in Safari and add it from there.',
  },
  android: {
    heading: 'Android',
    steps: [
      'Open the browser menu (three dots, usually at the top right).',
      'Tap Add to home screen or Install app.',
      'Tap Install to confirm.',
    ],
  },
  'desktop-chromium': {
    heading: 'Computer (Chrome or Microsoft Edge)',
    steps: [
      'Chrome: select the install icon in the address bar, or open the More menu and choose Cast, save, and share, then Install page as app.',
      'Microsoft Edge: open Settings and more, choose Apps, then Install this site as an app.',
    ],
  },
  'desktop-safari': {
    heading: 'Mac (Safari)',
    steps: ['In the menu bar, choose File, then Add to Dock.', 'Select Add.'],
  },
  other: {
    heading: 'Other browsers',
    steps: [
      'Look for Install or Add to home screen in your browser menu.',
      'If your browser does not offer it, bookmark this page instead. Chrome, Microsoft Edge and Safari support installation.',
    ],
  },
}
