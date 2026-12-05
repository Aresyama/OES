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

export interface AgendaValue {
  /** Null for guests: guests have no agenda. */
  sessionIds: ReadonlySet<string> | null
  sessions: Session[]
  conflicts: Map<string, Session[]>
  isSaved: (sessionId: string) => boolean
  toggle: (session: Session) => void
  clear: () => void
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
  /** Opens the demo sign-in dialog; runs onSignedIn with the demo user id after sign-in. */
  requestSignIn: (options: { title: string; description: string; onSignedIn?: (userId: string) => void }) => void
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
