import { createContext, useContext } from 'react'
import type { ContentIndex } from '../data/selectors'
import type { AttendeeProfile, Session } from '../data/types'
import type { ProfileDetails } from '../profile/profileFields'
import type { DemoUser } from '../prototype/prototypeConfig'

function useRequired<T>(context: React.Context<T | null>, name: string): T {
  const value = useContext(context)
  if (!value) throw new Error(`${name} is not available outside its provider`)
  return value
}

export interface AnnouncerValue {
  announce: (message: string) => void
}
export const AnnouncerContext = createContext<AnnouncerValue | null>(null)
export const useAnnounce = () => useRequired(AnnouncerContext, 'Announcer').announce

export interface DemoAuthValue {
  /** False when prototype mode is disabled; demo sign-in is then unavailable. */
  enabled: boolean
  user: DemoUser | null
  signIn: () => void
  signOut: () => void
}
export const DemoAuthContext = createContext<DemoAuthValue | null>(null)
export const useDemoAuth = () => useRequired(DemoAuthContext, 'DemoAuth')

export interface ClockValue {
  now: Date
  previewId: string | null
  moments: ReadonlyArray<{ id: string; label: string; iso: string }>
  setPreviewId: (id: string | null) => void
}
export const ClockContext = createContext<ClockValue | null>(null)
export const useClock = () => useRequired(ClockContext, 'Clock')

export type ConferenceDataValue = ContentIndex
export const ConferenceDataContext = createContext<ConferenceDataValue | null>(null)
export const useConferenceData = () => useRequired(ConferenceDataContext, 'ConferenceData')

/**
 * - guest: not signed in.
 * - checking: signed in; conference access or the saved agenda is still loading.
 * - ready: agenda loaded for an attendee who may add sessions.
 * - restricted: signed in without current eligibility; saved entries can be
 *   reviewed and removed but nothing can be added (owner cleanup).
 * - error: the saved agenda could not be loaded (never shown as empty).
 */
export type AgendaStatus = 'guest' | 'checking' | 'ready' | 'restricted' | 'error'

export interface AgendaValue {
  status: AgendaStatus
  /** Null for guests: guests have no agenda. */
  sessionIds: ReadonlySet<string> | null
  /** Saved sessions with public details, chronological (canceled included). */
  sessions: Session[]
  /** Saved entries whose public session can no longer be resolved. */
  unavailableIds: readonly string[]
  /** Overlaps among saved, non-canceled sessions. */
  conflicts: Map<string, Session[]>
  isSaved: (sessionId: string) => boolean
  /** A save or removal for this session is waiting for the server. */
  isPending: (sessionId: string) => boolean
  /** Adds or removes; asks guests to sign in first. */
  toggle: (session: Session) => void
  /** Removes an entry by id (also for unavailable sessions). */
  remove: (sessionId: string) => void
  clear: () => void
  refresh: () => void
  /** The most recent failed save or removal, shown next to that session's control. */
  failure: { sessionId: string; message: string } | null
  /** The last refresh failed; the agenda shown is the last one loaded. */
  stale: boolean
  lastUpdated: Date | null
  /** 'device' for the prototype's local demo agenda, 'account' for the live one. */
  storage: 'device' | 'account'
}
export const AgendaContext = createContext<AgendaValue | null>(null)
export const useAgenda = () => useRequired(AgendaContext, 'Agenda')

/**
 * - guest: not signed in (no profile).
 * - checking: access or the profile is still loading.
 * - ready: eligible attendee; the profile can be created, edited and published.
 * - restricted: signed in without current eligibility; owner cleanup only
 *   (withdraw directory consent, remove the profile).
 * - error: the profile could not be loaded (never shown as "no profile").
 */
export type ProfileStatus = 'guest' | 'checking' | 'ready' | 'restricted' | 'error'

export type ProfileWriteResult = { ok: true } | { ok: false; reason: 'failed' | 'denied' | 'stale' | 'busy' }

export interface ProfileValue {
  status: ProfileStatus
  /** The signed-in person's own profile; null when none exists. */
  profile: AttendeeProfile | null
  /** Changes when the account or conference changes; forms are reset with it. */
  identity: string
  /** A profile write is waiting for the server. */
  pending: boolean
  /** The last refresh failed; the profile shown is the last one loaded. */
  stale: boolean
  refresh: () => void
  /** Creates the profile or updates only the given fields. Never changes consent. */
  saveDetails: (changes: Partial<ProfileDetails>) => Promise<ProfileWriteResult>
  setDirectoryConsent: (enabled: boolean) => Promise<ProfileWriteResult>
  setEmailConsent: (enabled: boolean) => Promise<ProfileWriteResult>
  deleteProfile: () => Promise<ProfileWriteResult>
  /** Increments after each confirmed change that can affect the directory. */
  version: number
  /** 'device' for the prototype's demo profile, 'account' for the live one. */
  storage: 'device' | 'account'
  /** Prototype only: restores the original demo profile. */
  reset?: () => void
}
export const ProfileContext = createContext<ProfileValue | null>(null)
export const useOwnProfile = () => useRequired(ProfileContext, 'Profile')

export interface SignInPromptValue {
  /**
   * Opens sign-in. `onSignedIn` runs once the account may use the feature
   * (live mode: after membership verification); a returned message is shown
   * to the person.
   */
  requestSignIn: (options: { title: string; description: string; onSignedIn?: (userId: string) => string | void }) => void
  openAccount: () => void
}
export const SignInPromptContext = createContext<SignInPromptValue | null>(null)
export const useSignInPrompt = () => useRequired(SignInPromptContext, 'SignInPrompt')

export interface ContentStatusValue {
  lastUpdated: Date | null
  /** The last refresh failed; older content is shown. */
  stale: boolean
  /**
   * The service could not be reached and information saved on this device is
   * shown (the time it was saved). Private features require a connection.
   */
  offlineSavedAt: Date | null
  refreshing: boolean
  refresh: () => void
}
export const ContentStatusContext = createContext<ContentStatusValue | null>(null)
export const useContentStatus = () => useRequired(ContentStatusContext, 'ContentStatus')

/**
 * - guest: not signed in.
 * - checking: access or the first directory load is in progress.
 * - ineligible: signed in without a verified registration.
 * - revoked: directory access ended during this session.
 * - closed: the organizers closed directory browsing for this conference.
 * - ready: profiles loaded for an eligible viewer.
 * - error: the last load or refresh failed, or access could not be confirmed. Earlier
 *   results are hidden (never shown as empty or stale) until a load succeeds.
 */
export type DirectoryStatus = 'guest' | 'checking' | 'ineligible' | 'revoked' | 'closed' | 'ready' | 'error'

export type DirectoryLookup =
  | { status: 'ok'; profile: AttendeeProfile }
  | { status: 'unavailable' }
  | { status: 'denied' }
  | { status: 'error' }

export interface DirectoryValue {
  status: DirectoryStatus
  /** Empty unless status is ready. */
  profiles: AttendeeProfile[]
  refreshing: boolean
  lastUpdated: Date | null
  refresh: () => void
  /** Called by directory pages while they are open: loads now and refreshes periodically. Returns the cleanup. */
  watch: () => () => void
  /** Revalidates one listing by its opaque directory id. */
  lookup: (profileId: string) => Promise<DirectoryLookup>
}
export const DirectoryContext = createContext<DirectoryValue | null>(null)
export const useDirectory = () => useRequired(DirectoryContext, 'Directory')

/**
 * Saved People (private saved attendees and notes), live from the account's
 * owner-only database functions. Shown only while the directory is ready.
 * - unavailable: the directory is not ready (guest, checking, closed, revoked, error).
 * - loading: the first load for this account and conference is in progress.
 * - ready: saved entries loaded and confirmed against the current directory.
 * - error: the last load failed; earlier entries and notes are hidden.
 */
export type SavedContactsStatus = 'unavailable' | 'loading' | 'ready' | 'error'

export interface SavedContactEntry {
  profileId: string
  note: string | null
  noteVersion: number
}

export type NoteSaveResult =
  | { ok: true; contact: SavedContactEntry }
  | { ok: false; reason: 'conflict' | 'failed' | 'unavailable' | 'invalid' | 'denied' }

export type SavedRemoveResult = 'ok' | 'conflict' | 'failed'

export interface SavedContactsValue {
  status: SavedContactsStatus
  /** Changes with the account or conference; note drafts are discarded with it. */
  identity: string
  /** Confirmed saved entries for people currently visible in the directory, by listing id. */
  contacts: ReadonlyMap<string, SavedContactEntry>
  /** Saved state including pending saves and removals (for star buttons). */
  isSaved: (profileId: string) => boolean
  isPending: (profileId: string) => boolean
  save: (profile: AttendeeProfile) => void
  /** Removes the person and any note; refused as a conflict when the note changed elsewhere. */
  remove: (profile: AttendeeProfile, expectedNoteVersion: number) => Promise<SavedRemoveResult>
  /** Empty text deletes the note (the person stays saved). */
  saveNote: (profileId: string, text: string, expectedVersion: number) => Promise<NoteSaveResult>
  refresh: () => void
  /** The most recent failed save or removal, shown next to that person's control. */
  failure: { profileId: string; message: string } | null
  /** 'device' for the prototype's in-memory demo entries, 'account' for the live ones. */
  storage: 'device' | 'account'
}
export const SavedContactsContext = createContext<SavedContactsValue | null>(null)
export const useSavedContacts = () => useRequired(SavedContactsContext, 'SavedContacts')
