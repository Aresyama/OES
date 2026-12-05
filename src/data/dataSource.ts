import { getPrototypeDataset } from '../prototype/prototypeConfig'
import type { AttendeeProfile, ConferenceContent } from './types'

/**
 * Data-access boundary for the attendee interface. The prototype implementation
 * reads fictional local data; a Supabase implementation will replace it with
 * queries protected by Row Level Security, without changing callers.
 */

export type DirectoryViewer =
  | { kind: 'guest' }
  | { kind: 'attendee'; userId: string; ownProfile: AttendeeProfile | null }

export type DirectoryResult =
  | { status: 'ok'; profiles: AttendeeProfile[] }
  | { status: 'requires-verified-attendee' }

export interface ConferenceDataSource {
  loadContent(conferenceId: string): Promise<ConferenceContent>
  /** Opted-in directory profiles visible to the viewer (RLS equivalent). */
  listDirectory(conferenceId: string, viewer: DirectoryViewer): Promise<DirectoryResult>
}

export function emptyContent(conferenceId: string): ConferenceContent {
  return {
    conferenceId,
    isSample: false,
    welcomeMessage: null,
    days: [],
    sessionTypes: [],
    tracks: [],
    venues: [],
    rooms: [],
    speakers: [],
    sessions: [],
    sessionSpeakers: [],
    announcements: [],
    resources: [],
    sponsors: [],
    information: [],
  }
}

export function visibleDirectoryProfiles(
  sample: readonly AttendeeProfile[],
  ownProfile: AttendeeProfile | null,
): AttendeeProfile[] {
  const others = sample.filter((p) => p.directoryOptIn && p.id !== ownProfile?.id)
  return ownProfile?.directoryOptIn ? [...others, ownProfile] : others
}

export const prototypeDataSource: ConferenceDataSource = {
  async loadContent(conferenceId) {
    return getPrototypeDataset(conferenceId)?.content ?? emptyContent(conferenceId)
  },
  async listDirectory(conferenceId, viewer) {
    if (viewer.kind !== 'attendee') return { status: 'requires-verified-attendee' }
    const dataset = getPrototypeDataset(conferenceId)
    return { status: 'ok', profiles: visibleDirectoryProfiles(dataset?.attendees ?? [], viewer.ownProfile) }
  },
}
