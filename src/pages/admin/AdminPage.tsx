import { ShieldCheck } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { AdminMfa } from '../../auth/AdminMfa'
import { adminCopy } from '../../auth/authCopy'
import { useRequiredLiveAuth } from '../../auth/LiveAuthContext'
import { useSignInFlow } from '../../auth/SignInFlow'
import { Button } from '../../components/ui/Button'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { appConfig } from '../../config/appConfig'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'


type Assignment = { conferenceId: string; name: string | null }

function AdminFrame({ children, onSignOut }: { children: ReactNode; onSignOut?: () => void }) {
  return (
    <div className="min-h-dvh bg-[#f3f4f6] text-text">
      <header className="flex items-center justify-between gap-3 bg-[#1f2933] px-4 py-3 text-white md:px-8">
        <p className="flex items-center gap-2 text-label font-semibold">
          <ShieldCheck aria-hidden="true" size={18} />
          {appConfig.productName} administration
        </p>
        {onSignOut && (
          <button type="button" onClick={onSignOut} className="min-h-11 rounded-button px-3 text-label font-semibold underline underline-offset-4">
            Sign out
          </button>
        )}
      </header>
      <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-10 md:px-8">{children}</main>
    </div>
  )
}

function AdminSignIn() {
  const flow = useSignInFlow({ onAuthenticated: () => {} })
  return (
    <>
      <h1 className="text-page-title">{adminCopy.signInRequired}</h1>
      <p className="text-body">{adminCopy.signInText}</p>
      <section aria-labelledby="admin-sign-in" className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5">
        <h2 id="admin-sign-in" className="text-section-heading">
          {flow.title}
        </h2>
        <div className="text-body">{flow.description}</div>
        {flow.body}
        <div>{flow.footer}</div>
      </section>
    </>
  )
}

/**
 * Administrator entry point (live mode). Frontend states only mirror
 * authorization; every privileged database operation is still protected by
 * Row Level Security, which requires the assignment AND aal2.
 */
export function AdminPage() {
  const auth = useRequiredLiveAuth()
  useDocumentTitle('Administration', appConfig.productName)
  const [assignments, setAssignments] = useState<{ userId: string; list: Assignment[] } | 'error' | null>(null)
  const userId = auth.user?.id ?? null

  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!userId) return
    let active = true
    Promise.resolve(
      auth.client.from('conference_admins').select('conference_id, conferences(name)').eq('user_id', userId),
    )
      .then(({ data, error }) => {
        if (!active) return
        if (error) setAssignments('error')
        else
          setAssignments({
            userId,
            list: (data ?? []).map((row) => ({ conferenceId: row.conference_id, name: row.conferences?.name ?? null })),
          })
      })
      .catch(() => active && setAssignments('error'))
    return () => {
      active = false
    }
  }, [auth.client, userId, attempt])

  const retry = () => {
    setAssignments(null)
    setAttempt((n) => n + 1)
  }

  if (auth.status === 'initializing') {
    return (
      <AdminFrame>
        <LoadingState label="Checking sign-in" />
      </AdminFrame>
    )
  }
  if (auth.status === 'signed-out' || !userId) {
    return (
      <AdminFrame>
        <AdminSignIn />
      </AdminFrame>
    )
  }

  const signOut = () => void auth.signOut()
  const current = assignments && assignments !== 'error' && assignments.userId === userId ? assignments.list : null

  if (assignments === 'error') {
    return (
      <AdminFrame onSignOut={signOut}>
        <ErrorState title="Administrator access could not be checked" description="Check your connection and try again." onRetry={retry} />
      </AdminFrame>
    )
  }
  if (!current) {
    return (
      <AdminFrame onSignOut={signOut}>
        <LoadingState label="Checking administrator access" />
      </AdminFrame>
    )
  }
  if (current.length === 0) {
    return (
      <AdminFrame onSignOut={signOut}>
        <h1 className="text-page-title">{adminCopy.deniedTitle}</h1>
        <p className="text-body">{adminCopy.deniedText}</p>
        <Link to="/" className="self-start font-semibold text-[#1f2933] underline underline-offset-4">
          Return to the conference app
        </Link>
      </AdminFrame>
    )
  }

  const conferenceNames = (
    <ul className="list-disc pl-5 text-body">
      {current.map((a) => (
        <li key={a.conferenceId}>{a.name ?? 'Assigned conference'}</li>
      ))}
    </ul>
  )

  if (auth.aal !== 'aal2') {
    return (
      <AdminFrame onSignOut={signOut}>
        <h1 className="text-page-title">{adminCopy.verifyTitle}</h1>
        <section aria-label="Authenticator verification" className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5">
          <AdminMfa />
        </section>
      </AdminFrame>
    )
  }

  return (
    <AdminFrame onSignOut={signOut}>
      <h1 className="text-page-title">{adminCopy.authorizedTitle}</h1>
      <p className="text-body">{adminCopy.authorizedText}</p>
      <section aria-labelledby="admin-conferences" className="flex flex-col gap-2">
        <h2 id="admin-conferences" className="text-section-heading">
          Your conferences
        </h2>
        {conferenceNames}
      </section>
      <div>
        <Button variant="secondary" onClick={signOut}>
          Sign out
        </Button>
      </div>
    </AdminFrame>
  )
}
