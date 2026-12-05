import { createContext, useContext } from 'react'

/** Result of public.verify_conference_membership, plus client-side states. */
export type AccessState =
  | 'guest'
  | 'checking'
  | 'eligible'
  | 'not-matched'
  | 'unverified-email'
  | 'unavailable'
  | 'error'

export interface ConferenceAccessValue {
  access: AccessState
  /** An explicit conference_admins assignment exists (MFA still required). */
  adminAssigned: boolean
  refresh: () => void
}

export const ConferenceAccessContext = createContext<ConferenceAccessValue | null>(null)

/** Conference access in live mode; null in prototype mode. */
export function useConferenceAccess(): ConferenceAccessValue | null {
  return useContext(ConferenceAccessContext)
}

