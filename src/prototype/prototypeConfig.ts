import type { AttendeeProfile, ConferenceContent } from '../data/types'
import { oes2027PreviewMoments, oes2027SampleAttendees, oes2027SampleContent } from './oes2027Sample'

/**
 * Prototype mode: fictional sample content, simulated sign-in and local
 * browser persistence. Opt-in so that a production build fails safe: enabled
 * on the local dev server (and in tests), and in builds only when
 * VITE_ENABLE_PROTOTYPE=true (set automatically for the Cloudflare Pages
 * `development` branch). Otherwise the app shows empty content and no demo
 * sign-in. Simulated sign-in never grants database authorization.
 */
export const prototypeEnabled = import.meta.env.DEV || import.meta.env.VITE_ENABLE_PROTOTYPE === 'true'

/**
 * Prototype tools (time simulation): on the local dev server, and on hosted
 * builds only when VITE_ENABLE_PROTOTYPE_TOOLS=true (set automatically for the
 * Cloudflare Pages `development` branch). The design system preview remains
 * local-dev-server only.
 */
export const prototypeToolsEnabled =
  prototypeEnabled && (import.meta.env.DEV || import.meta.env.VITE_ENABLE_PROTOTYPE_TOOLS === 'true')

export const PROTOTYPE_LABEL = 'Prototype preview · Sample conference content'

export interface PrototypeDataset {
  content: ConferenceContent
  attendees: AttendeeProfile[]
  previewMoments: ReadonlyArray<{ id: string; label: string; iso: string }>
}

// Built only when prototype mode is on, so builds without it contain no sample data.
const datasets: Record<string, PrototypeDataset> = prototypeEnabled
  ? {
      'mock-oes2027': {
        content: oes2027SampleContent,
        attendees: oes2027SampleAttendees,
        previewMoments: oes2027PreviewMoments,
      },
    }
  : {}

export function getPrototypeDataset(conferenceId: string): PrototypeDataset | null {
  if (!prototypeEnabled) return null
  return datasets[conferenceId] ?? null
}

export interface DemoUser {
  id: string
  displayName: string
}

/** Fictional demonstration identity. Not a real account. */
export const DEMO_USER: DemoUser = { id: 'demo-sam-carter', displayName: 'Sam Carter' }

export function defaultDemoProfile(conferenceId: string): AttendeeProfile {
  return {
    id: `att-${DEMO_USER.id}`,
    conferenceId,
    firstName: 'Sam',
    lastName: 'Carter',
    organization: 'Regional Outdoor Collaborative',
    title: 'Program Coordinator',
    bio: null,
    interests: [],
    websiteUrl: null,
    linkedinUrl: null,
    publicEmail: null,
    showPublicEmail: false,
    directoryOptIn: false,
  }
}
