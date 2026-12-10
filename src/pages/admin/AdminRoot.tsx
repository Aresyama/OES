import { OfflineNotice } from '../../components/layout/OfflineNotice'
import { ShieldCheck } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link, Outlet } from 'react-router'
import { createAdminApi } from '../../admin/api'
import { AdminSessionContext, useAdminLoad, type AdminAssignment } from '../../admin/context'
import { AdminSessionGuard } from '../../admin/AdminSessionGuard'
import { AdminMfa } from '../../auth/AdminMfa'
import { adminCopy } from '../../auth/authCopy'
import { useRequiredLiveAuth } from '../../auth/LiveAuthContext'
import { useSignInFlow } from '../../auth/SignInFlow'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { appConfig } from '../../config/appConfig'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

export function AdminFrame({ children, onSignOut }: { children: ReactNode; onSignOut?: () => void }) {
  return (
    <div className="min-h-dvh bg-bg text-text">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 md:px-8">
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
      <main id="main-content" className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-10 md:px-8">
        {children}
      </main>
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
 * Administrator entry point (live mode): sign-in, assignment check and MFA
 * (aal2). These states only mirror authorization; every privileged database
 * and Storage operation is enforced by Row Level Security, which requires
 * the conference assignment AND aal2.
 */
export function AdminRoot() {
  const auth = useRequiredLiveAuth()
  useDocumentTitle('Administration', appConfig.productName)
  const userId = auth.user?.id ?? null
  const api = useMemo(() => createAdminApi(auth.client), [auth.client])
  const assignments = useAdminLoad(async (): Promise<{ assignments: AdminAssignment[]; creatorOrganizations: string[] } | null> => {
    if (!userId) return null
    const [rows, creatorOrganizations] = await Promise.all([
      api.listAssignments(userId),
      // Creation authority only adds an option; failing to read it never blocks administration.
      api.listCreatorOrganizations(userId).catch(() => [] as string[]),
    ])
    return {
      creatorOrganizations,
      assignments: rows.map((row) => ({
        conferenceId: row.conference_id,
        organizationId: row.conferences?.organization_id ?? null,
        slug: row.conferences?.slug ?? null,
        name: row.conferences?.name ?? null,
        status: row.conferences?.status ?? null,
        startDate: row.conferences?.start_date ?? null,
        endDate: row.conferences?.end_date ?? null,
      })),
    }
  }, [api, userId])

  const signOut = () => void auth.signOut()
  const session = useMemo(
    () =>
      userId && assignments.data
        ? {
            api,
            userId,
            email: auth.user?.email ?? null,
            assignments: assignments.data.assignments,
            creatorOrganizations: assignments.data.creatorOrganizations,
            reloadAssignments: assignments.reload,
            signOut,
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api, userId, auth.user?.email, assignments.data, assignments.reload],
  )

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
  if (assignments.status === 'error') {
    return (
      <AdminFrame onSignOut={signOut}>
        <ErrorState title="Administrator access could not be checked" description={assignments.error.message} onRetry={() => void assignments.reload()} />
      </AdminFrame>
    )
  }
  if (assignments.status === 'loading' || !session) {
    return (
      <AdminFrame onSignOut={signOut}>
        <LoadingState label="Checking administrator access" />
      </AdminFrame>
    )
  }
  if (session.assignments.length === 0) {
    return (
      <AdminFrame onSignOut={signOut}>
        <h1 className="text-page-title">{adminCopy.deniedTitle}</h1>
        <p className="text-body">{adminCopy.deniedText}</p>
        <Link to="/" className="self-start font-semibold underline underline-offset-4">
          Return to the conference app
        </Link>
      </AdminFrame>
    )
  }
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
    <AdminSessionContext.Provider value={session}>
      <AdminSessionGuard>
        <div className="empty:hidden px-4 pt-3 md:px-8">
          <OfflineNotice text="You're offline. Administration needs an internet connection: changes cannot be saved and nothing is queued until you reconnect." />
        </div>
        <Outlet />
      </AdminSessionGuard>
    </AdminSessionContext.Provider>
  )
}
