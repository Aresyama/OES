import { useConferenceAccess } from '../access/conferenceAccessContext'
import { accessStatusLabel } from '../auth/authCopy'
import { useLiveAuth } from '../auth/LiveAuthContext'
import { useDemoAuth } from './contexts'

export interface AccountSummary {
  signedIn: boolean
  /** Primary line; never the email address (shown only inside the account dialog). */
  name: string
  detail: string
  label: string
}

/** Account display for headers and navigation, in either app mode. */
export function useAccountSummary(): AccountSummary {
  const demo = useDemoAuth()
  const live = useLiveAuth()
  const access = useConferenceAccess()
  if (live) {
    if (live.status === 'signed-in') {
      const detail = access ? accessStatusLabel[access.access] : 'Signed in'
      return { signedIn: true, name: 'Signed in', detail, label: `Account: signed in, ${detail}` }
    }
    const detail = live.status === 'initializing' ? 'Checking sign-in…' : 'Guest'
    return { signedIn: false, name: 'Account', detail, label: 'Account' }
  }
  if (demo.user) {
    return { signedIn: true, name: demo.user.displayName, detail: 'Demo attendee', label: `Account: ${demo.user.displayName} (demo)` }
  }
  return { signedIn: false, name: 'Account', detail: 'Guest', label: 'Account' }
}
