import { createContext, useContext } from 'react'

/**
 * - none: no association, not eligible, or signed out (never says which).
 * - checking: loading.
 * - linked: an eligible attendee whose account an organizer linked to a speaker record.
 * - error: the association could not be checked.
 */
export type SpeakerLinkStatus = 'none' | 'checking' | 'linked' | 'error'

export type DisclosureResult = { ok: true } | { ok: false; reason: 'directory_required' | 'speaker_unpublished' | 'not_eligible' | 'failed' }

export interface SpeakerLinkValue {
  status: SpeakerLinkStatus
  /** The linked speaker record, only while it is published. */
  speakerId: string | null
  /** False while the linked speaker profile is not published. */
  published: boolean
  /** The attendee chose to show in the directory that they are a speaker. */
  disclosure: boolean
  pending: boolean
  refresh: () => void
  setDisclosure: (enabled: boolean) => Promise<DisclosureResult>
}

export const noSpeakerLink: SpeakerLinkValue = {
  status: 'none',
  speakerId: null,
  published: false,
  disclosure: false,
  pending: false,
  refresh: () => {},
  setDisclosure: async () => ({ ok: false, reason: 'not_eligible' }),
}

export const SpeakerLinkContext = createContext<SpeakerLinkValue>(noSpeakerLink)
export const useSpeakerLink = () => useContext(SpeakerLinkContext)
