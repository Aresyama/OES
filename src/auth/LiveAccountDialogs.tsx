import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { bypassUnsavedGuard } from '../profile/unsavedGuard'
import { useConferenceAccess } from '../access/conferenceAccessContext'
import { accessCopy, accessStatusLabel } from './authCopy'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { buttonClasses } from '../components/ui/buttonStyles'
import { Dialog } from '../components/ui/Dialog'
import { LoadingState } from '../components/ui/States'
import { conferencePath } from '../conference/paths'
import type { ConferenceConfig } from '../conference/types'
import { LiveAgendaProvider } from '../agenda/LiveAgendaProvider'
import { pageCopy } from '../content/pageCopy'
import { SignInPromptContext, useAnnounce, useOwnProfile } from '../state/contexts'
import { useRequiredLiveAuth } from './LiveAuthContext'
import { useSignInFlow } from './SignInFlow'



function RegistrationInfoLink({ conference, onNavigate }: { conference: ConferenceConfig; onNavigate: () => void }) {
  const classes = buttonClasses({ variant: 'secondary', className: 'justify-center text-center' })
  if (conference.registrationUrl) {
    return (
      <a className={classes} href={conference.registrationUrl} target="_blank" rel="noopener noreferrer">
        {accessCopy.registrationInfo}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    )
  }
  return (
    <Link className={classes} to={conferencePath(conference.slug, 'info')} onClick={onNavigate}>
      {accessCopy.registrationInfo}
    </Link>
  )
}

type Mode = 'closed' | 'sign-in' | 'result' | 'account'

type PendingAction = (userId: string) => string | void

/**
 * Live-mode replacement for the prototype's demo sign-in and account dialogs.
 * Provides the same SignInPrompt context so existing pages keep working. An
 * action requested before sign-in (such as saving a session) is kept in memory
 * and runs only once the account is verified as an eligible attendee of this
 * conference; it is dropped if the dialog is dismissed or access is refused.
 */
export function LiveAccountProvider({ conference, children }: { conference: ConferenceConfig; children: ReactNode }) {
  const auth = useRequiredLiveAuth()
  const access = useConferenceAccess()
  const announce = useAnnounce()
  const navigate = useNavigate()
  const ownProfile = useOwnProfile()
  const [mode, setMode] = useState<Mode>('closed')
  const [actionNote, setActionNote] = useState<string | null>(null)
  const pendingAction = useRef<PendingAction | null>(null)
  const close = useCallback(() => {
    pendingAction.current = null
    setMode('closed')
  }, [])

  const flow = useSignInFlow({
    onAuthenticated: () => {
      setMode('result')
      announce('Signed in.')
    },
  })

  const { reset: resetFlow } = flow
  const openSignIn = useCallback(() => {
    resetFlow()
    setMode(auth.status === 'signed-in' ? 'result' : 'sign-in')
  }, [auth.status, resetFlow])

  const promptValue = useMemo(
    () => ({
      requestSignIn: (options?: { onSignedIn?: PendingAction }) => {
        pendingAction.current = options?.onSignedIn ?? null
        setActionNote(null)
        openSignIn()
      },
      openAccount: () => setMode('account'),
    }),
    [openSignIn],
  )

  // Complete or drop the pending action once conference access is known.
  const accessState = access?.access ?? 'guest'
  const userId = auth.status === 'signed-in' ? (auth.user?.id ?? null) : null
  useEffect(() => {
    const action = pendingAction.current
    if (!action || !userId || accessState === 'guest' || accessState === 'checking') return
    pendingAction.current = null
    if (accessState !== 'eligible') return
    void Promise.resolve().then(() => {
      const note = action(userId)
      if (note) setActionNote(note)
    })
  }, [accessState, userId])

  const signOut = async () => {
    await auth.signOut()
    announce('Signed out.')
  }

  const switchEmail = async () => {
    await auth.signOut()
    resetFlow()
    setMode('sign-in')
  }

  const state = access?.access ?? 'guest'
  let dialog: { title: string; description?: ReactNode; body?: ReactNode; footer?: ReactNode } | null = null

  if (mode === 'sign-in') {
    dialog = { title: flow.title, description: flow.description, body: flow.body, footer: flow.footer }
  } else if (mode === 'result') {
    if (state === 'checking' || state === 'guest') {
      dialog = { title: 'Signing in', body: <LoadingState label={accessCopy.checking} /> }
    } else if (state === 'eligible' && ownProfile.status === 'checking') {
      dialog = { title: 'Signing in', body: <LoadingState label={accessCopy.checking} /> }
    } else if (state === 'eligible' && ownProfile.status === 'ready' && !ownProfile.profile) {
      // Optional, dismissible invitation for attendees without a profile; shown only after sign-in.
      const go = (section: 'schedule' | 'profile') => {
        close()
        navigate(conferencePath(conference.slug, section))
      }
      dialog = {
        title: pageCopy.onboarding.title,
        description: (
          <>
            <p>{accessCopy.verifiedText}</p>
            <p className="mt-2">{pageCopy.onboarding.text}</p>
          </>
        ),
        body: (
          <div className="flex flex-col gap-3">
            {actionNote && <Alert tone="info">{actionNote}</Alert>}
            <div className="flex flex-col gap-2">
              <Button onClick={() => go('profile')}>{pageCopy.onboarding.profile}</Button>
              <Button variant="secondary" onClick={() => go('schedule')}>
                {pageCopy.onboarding.schedule}
              </Button>
            </div>
          </div>
        ),
        footer: (
          <Button variant="secondary" onClick={close}>
            {pageCopy.onboarding.later}
          </Button>
        ),
      }
    } else if (state === 'eligible') {
      dialog = {
        title: accessCopy.verifiedTitle,
        description: accessCopy.verifiedText,
        body: actionNote ? <Alert tone="info">{actionNote}</Alert> : undefined,
        footer: <Button onClick={close}>{accessCopy.continueBrowsing}</Button>,
      }
    } else if (state === 'unavailable') {
      dialog = {
        title: accessCopy.unavailableTitle,
        description: accessCopy.unavailableText,
        footer: <Button onClick={close}>{accessCopy.continueBrowsing}</Button>,
      }
    } else if (state === 'error') {
      dialog = {
        title: accessCopy.errorTitle,
        description: accessCopy.errorText,
        footer: (
          <>
            <Button variant="secondary" onClick={close}>
              {accessCopy.continueBrowsing}
            </Button>
            <Button onClick={() => access?.refresh()}>{accessCopy.tryAgain}</Button>
          </>
        ),
      }
    } else {
      dialog = {
        title: accessCopy.unmatchedTitle,
        description: (
          <>
            <p>{accessCopy.unmatchedText}</p>
            <p className="mt-2">{accessCopy.unmatchedRecent}</p>
          </>
        ),
        body: (
          <div className="flex flex-col gap-2">
            <Button variant="secondary" onClick={() => access?.refresh()}>
              {accessCopy.tryAgain}
            </Button>
            <Button variant="secondary" onClick={() => void switchEmail()}>
              {accessCopy.differentEmail}
            </Button>
            <RegistrationInfoLink conference={conference} onNavigate={close} />
          </div>
        ),
        footer: <Button onClick={close}>{accessCopy.continueBrowsing}</Button>,
      }
    }
  } else if (mode === 'account') {
    if (auth.status !== 'signed-in' || !auth.user) {
      dialog = {
        title: 'Account',
        description: "You're browsing as a guest.",
        body: <RegistrationInfoLink conference={conference} onNavigate={close} />,
        footer: (
          <>
            <Button variant="secondary" onClick={close}>
              Close
            </Button>
            <Button onClick={openSignIn}>Sign in</Button>
          </>
        ),
      }
    } else {
      dialog = {
        title: 'Account',
        body: (
          <div className="flex flex-col gap-3">
            <div className="rounded-card bg-brand-subtle p-3">
              <p className="text-meta">Signed in as (visible only to you)</p>
              <p className="text-card-heading break-all">{auth.user.email}</p>
            </div>
            <div>
              <p className="text-meta">Conference access</p>
              <p className="text-body">{accessStatusLabel[state]}</p>
            </div>
            {(state === 'not-matched' || state === 'unverified-email' || state === 'error') && (
              <Button variant="secondary" size="sm" onClick={() => setMode('result')}>
                Registration options
              </Button>
            )}
            {access?.adminAssigned && (
              <Alert tone="info">
                You have administrator access to this conference.{' '}
                <Link to="/admin" className="font-semibold underline underline-offset-2" onClick={close}>
                  Open administrator sign-in
                </Link>
              </Alert>
            )}
          </div>
        ),
        footer: (
          <>
            <Button variant="secondary" onClick={close}>
              Close
            </Button>
            <Button
              onClick={() => {
                close()
                void signOut().then(() => navigate(conferencePath(conference.slug), { state: bypassUnsavedGuard }))
              }}
            >
              Sign out
            </Button>
          </>
        ),
      }
    }
  }

  return (
    <SignInPromptContext.Provider value={promptValue}>
      <LiveAgendaProvider conferenceId={conference.id}>{children}</LiveAgendaProvider>
      <Dialog open={dialog !== null} onClose={close} title={dialog?.title ?? ''} description={dialog?.description} footer={dialog?.footer}>
        {dialog?.body}
      </Dialog>
    </SignInPromptContext.Provider>
  )
}
