import { createContext, useContext } from 'react'
import type { ContentIndex } from '../data/selectors'
import type { AttendeeProfile, Session } from '../data/types'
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

export interface ProfileValue {
  profile: AttendeeProfile | null
  save: (profile: AttendeeProfile) => void
  reset: () => void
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
  refreshing: boolean
  refresh: () => void
}
export const ContentStatusContext = createContext<ContentStatusValue | null>(null)
export const useContentStatus = () => useRequired(ContentStatusContext, 'ContentStatus')
