import { appMode } from '../config/appMode'
import type { AttendeeProfile, ConferenceContent } from '../data/types'
import { oes2027PreviewMoments, oes2027SampleAttendees, oes2027SampleContent } from './oes2027Sample'

// Same decision as appMode, written as a literal expression in this module so
// the bundler can drop prototype code and sample data from live builds
// (cross-module constants are not folded).
const prototypeBuild =
  import.meta.env.VITE_APP_MODE === 'prototype' || (import.meta.env.VITE_APP_MODE !== 'live' && import.meta.env.DEV)

/**
 * Prototype mode: fictional sample content, simulated sign-in and local
 * browser persistence. Enabled only by the build-time app mode (see
 * src/config/appMode.ts); simulated sign-in never grants database access.
 */
export const prototypeEnabled = prototypeBuild && appMode === 'prototype'

/**
 * Prototype tools (time simulation): on the local dev server, and in hosted
 * prototype builds only when VITE_ENABLE_PROTOTYPE_TOOLS=true. The design
 * system preview remains local-dev-server only.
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
