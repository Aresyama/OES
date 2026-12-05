import { useMemo, type ReactNode } from 'react'
import { useConferenceAccess } from '../access/conferenceAccessContext'
import { useRequiredLiveAuth } from '../auth/LiveAuthContext'
import type { ConferenceDataSource, DirectoryViewer } from '../data/dataSource'
import { DirectoryProvider, type DirectoryEligibility } from '../directory/DirectoryProvider'
import { ProfileContext, type ProfileValue } from '../state/contexts'
import { useLiveProfile } from './useLiveProfile'

/**
 * Live-mode own profile and attendee directory, behind the same
 * ProfileContext and DirectoryContext the pages use in prototype mode.
 * The directory needs current eligibility; an administrator assignment or
 * MFA never substitutes for it.
 */
export function LiveProfileProvider({
  conferenceId,
  source,
  children,
}: {
  conferenceId: string
  source: () => ConferenceDataSource
  children: ReactNode
}) {
  const auth = useRequiredLiveAuth()
  const access = useConferenceAccess()
  const userId = auth.status === 'signed-in' ? (auth.user?.id ?? null) : null
  const accessState = userId ? (access?.access ?? 'checking') : 'guest'
  const refreshAccess = access?.refresh ?? (() => {})

  const live = useLiveProfile({ client: auth.client, conferenceId, userId, access: accessState, onDenied: refreshAccess })
  const profile = useMemo<ProfileValue>(() => ({ ...live, storage: 'account' }), [live])

  const viewer = useMemo<DirectoryViewer>(
    () => (userId ? { kind: 'attendee', userId, ownProfile: null } : { kind: 'guest' }),
    [userId],
  )
  const eligibility: DirectoryEligibility =
    accessState === 'eligible'
      ? 'eligible'
      : accessState === 'checking' || accessState === 'guest'
        ? 'checking'
        : accessState === 'error'
          ? 'uncertain'
          : 'ineligible'

  return (
    <ProfileContext.Provider value={profile}>
      <DirectoryProvider
        source={source}
        conferenceId={conferenceId}
        viewer={viewer}
        eligibility={eligibility}
        ownVersion={live.version}
        onDenied={refreshAccess}
      >
        {children}
      </DirectoryProvider>
    </ProfileContext.Provider>
  )
}
