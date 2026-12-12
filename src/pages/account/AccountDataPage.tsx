import { OfflineNotice } from '../../components/layout/OfflineNotice'
import { UserRound } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useRequiredLiveAuth } from '../../auth/LiveAuthContext'
import { useSignInFlow } from '../../auth/SignInFlow'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { appConfig } from '../../config/appConfig'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useAnnounce } from '../../state/contexts'

interface Row {
  conference_id: string
  conference_name: string
  conference_status: string
  has_profile: boolean
  directory_listed: boolean
  email_shared: boolean
  agenda_count: number
  saved_contact_count: number
}

type Action = { kind: 'withdraw' | 'agenda' | 'saved' | 'profile'; row: Row }

const actionCopy = {
  withdraw: {
    title: 'Stop directory listing?',
    text: 'Your profile is removed from the attendee directory and your contact email is no longer shared. Your profile details are kept.',
    confirm: 'Stop listing',
    done: 'Directory listing stopped.',
  },
  agenda: {
    title: 'Clear your saved agenda?',
    text: 'All sessions you saved for this conference are removed from your personal agenda. This cannot be undone.',
    confirm: 'Clear agenda',
    done: 'Saved agenda cleared.',
  },
  saved: {
    title: 'Clear saved people and notes?',
    text: 'Everyone in your Saved People for this conference is removed, together with your private notes about them. Their profiles are not affected and they are not notified. This cannot be undone.',
    confirm: 'Clear saved people and notes',
    done: 'Saved people and notes cleared.',
  },
  profile: {
    title: 'Delete your profile?',
    text: 'Your attendee profile for this conference is deleted and removed from the directory. This cannot be undone.',
    confirm: 'Delete profile',
    done: 'Profile deleted.',
  },
} as const

const statusLabel: Record<string, string> = { published: 'Open', draft: 'Not currently available', archived: 'Ended (archived)' }

/**
 * Account data (live mode): lets a signed-in person withdraw directory
 * consent, clear their agenda or Saved People (with notes) or delete their
 * profile for any conference,
 * including draft or archived conferences they can no longer open. Uses only
 * owner-scoped database permissions; nothing is cached.
 */
export function AccountDataPage() {
  const auth = useRequiredLiveAuth()
  const announce = useAnnounce()
  useDocumentTitle('Your conference data', appConfig.productName)
  const flow = useSignInFlow({ onAuthenticated: () => {} })
  const userId = auth.user?.id ?? null
  // Keyed by account: another account's data is never shown after a sign-in switch.
  const [loaded, setLoaded] = useState<{ userId: string; rows: Row[] | null; failed: boolean } | null>(null)
  const current = loaded && loaded.userId === userId ? loaded : null
  const rows = current?.rows ?? null
  const failed = current?.failed ?? false
  const [action, setAction] = useState<Action | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const [attempt, setAttempt] = useState(0)
  const load = useCallback(() => setAttempt((n) => n + 1), [])

  useEffect(() => {
    if (!userId) return
    let active = true
    void auth.client.rpc('my_conference_data').then(({ data, error: loadError }) => {
      if (active) setLoaded({ userId, rows: loadError ? null : (data as Row[]), failed: Boolean(loadError) })
    })
    return () => {
      active = false
    }
  }, [auth.client, userId, attempt])

  const confirm = async () => {
    if (!action || !userId || busy) return
    setBusy(true)
    setError(false)
    const id = action.row.conference_id
    const result =
      action.kind === 'withdraw'
        ? await auth.client.rpc('withdraw_directory_consent', { p_conference_id: id })
        : action.kind === 'agenda'
          ? await auth.client.from('agenda_entries').delete().eq('conference_id', id).eq('user_id', userId)
          : action.kind === 'saved'
            ? await auth.client.rpc('clear_saved_contacts', { p_conference_id: id })
            : await auth.client.from('attendee_profiles').delete().eq('conference_id', id).eq('user_id', userId)
    setBusy(false)
    if (result.error) {
      setError(true)
      return
    }
    const done = actionCopy[action.kind].done
    setAction(null)
    setMessage(done)
    announce(done)
    load()
  }

  let body
  if (auth.status === 'initializing') body = <LoadingState label="Checking sign-in" />
  else if (!userId) {
    body = (
      <section aria-labelledby="account-sign-in" className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5">
        <h2 id="account-sign-in" className="text-section-heading">
          {flow.title}
        </h2>
        <div className="text-body">{flow.description}</div>
        {flow.body}
        <div>{flow.footer}</div>
      </section>
    )
  } else if (failed) body = <ErrorState title="Your data could not be loaded" description="Check your connection and try again." onRetry={() => {
        setLoaded(null)
        load()
      }} />
  else if (!rows) body = <LoadingState label="Loading your data" />
  else if (rows.length === 0) {
    body = <EmptyState icon={<UserRound size={24} />} title="No conference data" description="You have no attendee profile, saved agenda or saved people in any conference." />
  } else {
    body = (
      <ul className="flex flex-col gap-3">
        {rows.map((row) => (
          <li key={row.conference_id} className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-section-heading">{row.conference_name}</h2>
              <Badge tone={row.conference_status === 'published' ? 'success' : 'neutral'}>{statusLabel[row.conference_status] ?? row.conference_status}</Badge>
            </div>
            <ul className="text-body">
              <li>Profile: {row.has_profile ? 'saved' : 'none'}</li>
              <li>Directory: {row.directory_listed ? `listed${row.email_shared ? ', contact email shared' : ''}` : 'not listed'}</li>
              <li>Saved sessions: {row.agenda_count}</li>
              <li>Saved people (with private notes): {row.saved_contact_count ?? 0}</li>
            </ul>
            <div className="flex flex-wrap gap-2">
              {(row.directory_listed || row.email_shared) && (
                <Button variant="secondary" onClick={() => setAction({ kind: 'withdraw', row })}>
                  Stop directory listing
                </Button>
              )}
              {row.agenda_count > 0 && (
                <Button variant="secondary" onClick={() => setAction({ kind: 'agenda', row })}>
                  Clear saved agenda
                </Button>
              )}
              {row.saved_contact_count > 0 && (
                <Button variant="secondary" onClick={() => setAction({ kind: 'saved', row })}>
                  Clear saved people and notes
                </Button>
              )}
              {row.has_profile && (
                <Button variant="danger" onClick={() => setAction({ kind: 'profile', row })}>
                  Delete profile
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    )
  }

  const copy = action ? actionCopy[action.kind] : null
  return (
    <div className="min-h-dvh bg-bg text-text">
      <header className="border-b border-border bg-surface px-4 py-3 md:px-8">
        <p className="text-label font-semibold">{appConfig.productName}</p>
      </header>
      <main id="main-content" className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-10 md:px-8">
        <h1 className="text-page-title">Your conference data</h1>
        <OfflineNotice text="You're offline. Your conference data is never saved for offline use; connect to the internet to review or remove it." />
        <p className="text-body">
          Your attendee profiles, directory listings, saved agendas and saved people with private notes, including for conferences that have ended or are no longer available.
          Only you can see this page.
        </p>
        {message && (
          <Alert tone="success" live>
            {message}
          </Alert>
        )}
        {body}
        {userId && (
          <div className="flex flex-wrap gap-4">
            <Link to="/" className="min-h-11 content-center font-semibold underline underline-offset-4">
              Return to the conference app
            </Link>
            <button type="button" onClick={() => void auth.signOut()} className="min-h-11 font-semibold underline underline-offset-4">
              Sign out
            </button>
          </div>
        )}
      </main>
      <Dialog
        open={action !== null}
        onClose={() => !busy && setAction(null)}
        title={copy?.title ?? ''}
        description={action ? `${action.row.conference_name}. ${copy?.text}` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAction(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant={action?.kind === 'withdraw' ? 'primary' : 'danger'} loading={busy} onClick={() => void confirm()}>
              {copy?.confirm}
            </Button>
          </>
        }
      >
        {error && (
          <Alert tone="error" live>
            The change was not confirmed. Check your connection and try again.
          </Alert>
        )}
      </Dialog>
    </div>
  )
}
