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
  /** The organizers closed directory browsing for this conference (enforced by the database). */
  | { status: 'closed' }

export type DirectoryProfileResult =
  | { status: 'ok'; profile: AttendeeProfile | null }
  | { status: 'requires-verified-attendee' }
  | { status: 'closed' }

export interface ConferenceDataSource {
  loadContent(conferenceId: string): Promise<ConferenceContent>
  /**
   * Opted-in directory profiles visible to the viewer. Rejects when the
   * request fails, so a failure is never mistaken for an empty directory.
   */
  listDirectory(conferenceId: string, viewer: DirectoryViewer): Promise<DirectoryResult>
  /** One listing by its opaque directory id; null when it is not visible (never says why). */
  getDirectoryProfile(conferenceId: string, profileId: string, viewer: DirectoryViewer): Promise<DirectoryProfileResult>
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
  async getDirectoryProfile(conferenceId, profileId, viewer) {
    const result = await this.listDirectory(conferenceId, viewer)
    if (result.status !== 'ok') return result
    return { status: 'ok', profile: result.profiles.find((p) => p.id === profileId) ?? null }
  },
}
