import {
  Activity,
  CalendarClock,
  ExternalLink,
  Eye,
  FileStack,
  FolderOpen,
  Handshake,
  Info,
  LayoutDashboard,
  ListTree,
  MapPin,
  Megaphone,
  Menu,
  Mic,
  Settings,
  Users,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useNavigate, useParams } from 'react-router'
import { AdminConferenceContext, useAdminLoad, useAdminSession } from '../../admin/context'
import { sortAssignments } from '../../admin/lifecycle'
import { PublicationBadge } from '../../admin/components/common'
import { adminPath, type AdminSection } from '../../admin/paths'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { appConfig } from '../../config/appConfig'
import { sampleDataNotice } from '../../config/appMode'
import { formatConferenceDates } from '../../conference/format'
import { conferencePath } from '../../conference/paths'
import { cn } from '../../lib/cn'
import { bypassUnsavedGuard } from '../../profile/unsavedGuard'
import { AdminFrame } from './AdminRoot'

const navGroups: Array<{ label: string; items: Array<{ section: AdminSection; label: string; icon: typeof Activity }> }> = [
  {
    label: 'Conference',
    items: [
      { section: 'overview', label: 'Overview', icon: LayoutDashboard },
      { section: 'settings', label: 'Settings', icon: Settings },
      { section: 'preview', label: 'Draft preview', icon: Eye },
    ],
  },
  {
    label: 'Program',
    items: [
      { section: 'schedule', label: 'Schedule', icon: CalendarClock },
      { section: 'program', label: 'Days, types and tracks', icon: ListTree },
      { section: 'speakers', label: 'Speakers', icon: Mic },
      { section: 'locations', label: 'Venues and rooms', icon: MapPin },
    ],
  },
  {
    label: 'Content',
    items: [
      { section: 'announcements', label: 'Announcements', icon: Megaphone },
      { section: 'resources', label: 'Resources', icon: FolderOpen },
      { section: 'sponsors', label: 'Sponsors', icon: Handshake },
      { section: 'info', label: 'Conference information', icon: Info },
      { section: 'files', label: 'Files', icon: FileStack },
    ],
  },
  {
    label: 'Registration',
    items: [{ section: 'attendees', label: 'Attendees', icon: Users }],
  },
  {
    label: 'Records',
    items: [{ section: 'activity', label: 'Activity', icon: Activity }],
  },
]

function AdminNav({ slug, onNavigate }: { slug: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Administration" className="flex flex-col gap-4">
      {navGroups.map((group) => (
        <div key={group.label} className="flex flex-col gap-1">
          <p className="px-3 text-meta font-semibold uppercase tracking-wide">{group.label}</p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map(({ section, label, icon: Icon }) => (
              <li key={section}>
                <NavLink
                  to={adminPath(slug, section)}
                  end={section === 'overview'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center gap-3 rounded-button px-3 text-label',
                      isActive ? 'bg-selected font-semibold text-selected-text' : 'hover:bg-hover',
                    )
                  }
                >
                  <Icon aria-hidden="true" size={18} />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

/**
 * Administration shell for one conference: identity, publication status,
 * environment indicator, navigation (sidebar on wide screens, a menu on
 * phones), attendee-app link and account controls.
 */
export function AdminConferenceLayout() {
  const { conferenceSlug = '' } = useParams()
  const session = useAdminSession()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const assignment = session.assignments.find((a) => a.slug === conferenceSlug.toLowerCase())
  const state = useAdminLoad(() => session.api.loadConferenceBySlug(conferenceSlug), [session.api, conferenceSlug])

  if (!assignment) {
    return (
      <AdminFrame onSignOut={session.signOut}>
        <h1 className="text-page-title">Conference not available</h1>
        <p className="text-body">This conference does not exist, or your account is not assigned to administer it.</p>
        <Link to="/admin" className="self-start font-semibold underline underline-offset-4">
          Choose a conference
        </Link>
      </AdminFrame>
    )
  }
  if (state.status === 'loading') {
    return (
      <AdminFrame onSignOut={session.signOut}>
        <LoadingState label="Loading conference" />
      </AdminFrame>
    )
  }
  if (state.status === 'error' || !state.data) {
    return (
      <AdminFrame onSignOut={session.signOut}>
        <ErrorState
          title="The conference could not be loaded"
          description={state.error?.message ?? 'The conference could not be found.'}
          onRetry={() => void state.reload()}
        />
      </AdminFrame>
    )
  }
  const conference = state.data
  if (conference.slug !== conferenceSlug) return <Navigate to={adminPath(conference.slug)} replace />

  const contextValue = {
    conference,
    setConference: (row: typeof conference) => state.setData(() => row),
    reload: state.reload,
  }

  return (
    <AdminConferenceContext.Provider value={contextValue}>
      {/* Keyed by conference: no page or form state carries over when switching conferences. */}
      <div key={conference.id} className="min-h-dvh bg-bg text-text">
        <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-button focus:bg-surface focus:p-3">
          Skip to main content
        </a>
        <header className="sticky top-0 z-30 border-b border-border bg-surface">
          {sampleDataNotice && (
            <p className="bg-warning-bg px-4 py-1 text-center text-meta font-semibold text-warning">Development environment: fictional data only</p>
          )}
          <div className="flex items-center gap-3 px-4 py-2 md:px-6">
            <button
              type="button"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-button lg:hidden"
              aria-expanded={menuOpen}
              aria-controls="admin-mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X aria-hidden="true" size={22} /> : <Menu aria-hidden="true" size={22} />}
              <span className="sr-only">{menuOpen ? 'Close navigation' : 'Open navigation'}</span>
            </button>
            <div className="flex min-w-0 grow flex-col">
              <p className="text-meta">{appConfig.productName} administration</p>
              <p className="flex flex-wrap items-center gap-2 text-label font-semibold">
                <span className="truncate">{conference.name}</span>
                <PublicationBadge status={conference.status} />
              </p>
            </div>
            <a
              href={conferencePath(conference.slug)}
              target="_blank"
              rel="noreferrer"
              className="hidden min-h-11 items-center gap-1 rounded-button px-2 text-label font-semibold underline underline-offset-4 sm:flex"
            >
              View attendee app
              <ExternalLink aria-hidden="true" size={16} />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
            <details className="relative">
              <summary className="flex min-h-11 cursor-pointer list-none items-center whitespace-nowrap rounded-button px-2 text-label font-semibold">Account</summary>
              <div className="absolute right-0 z-40 mt-1 flex w-64 flex-col gap-2 rounded-card border border-border bg-surface p-3 shadow-overlay">
                <p className="break-all text-meta">{session.email ?? 'Signed in'}</p>
                {session.assignments.length > 1 && (
                  <Link to="/admin" className="min-h-11 content-center text-label font-semibold underline underline-offset-4">
                    Switch conference ({session.assignments.length} assigned)
                  </Link>
                )}
                <a href={conferencePath(conference.slug)} target="_blank" rel="noreferrer" className="min-h-11 content-center text-label font-semibold underline underline-offset-4 sm:hidden">
                  View attendee app (new tab)
                </a>
                <button
                  type="button"
                  onClick={() => {
                    session.signOut()
                    void navigate('/admin', { state: bypassUnsavedGuard, replace: true })
                  }}
                  className="min-h-11 text-left text-label font-semibold underline underline-offset-4"
                >
                  Sign out
                </button>
              </div>
            </details>
          </div>
          {menuOpen && (
            <div id="admin-mobile-nav" className="max-h-[75dvh] overflow-y-auto border-t border-border px-3 py-3 lg:hidden">
              <AdminNav slug={conference.slug} onNavigate={() => setMenuOpen(false)} />
            </div>
          )}
        </header>
        <div className="mx-auto flex max-w-7xl gap-6 px-4 md:px-6">
          <aside className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] w-64 shrink-0 overflow-y-auto py-6 lg:block">
            <AdminNav slug={conference.slug} />
          </aside>
          <main id="main-content" tabIndex={-1} className="flex min-w-0 grow flex-col gap-5 py-6 pb-16">
            <Outlet />
          </main>
        </div>
      </div>
    </AdminConferenceContext.Provider>
  )
}

/** /admin: opens the only assigned conference, or lists the assigned conferences. */
export function AdminHomePage() {
  const session = useAdminSession()
  const usable = sortAssignments(session.assignments.filter((a) => a.slug))
  if (usable.length === 1) return <Navigate to={adminPath(usable[0].slug!)} replace />
  return (
    <AdminFrame onSignOut={session.signOut}>
      <h1 className="text-page-title">Choose a conference</h1>
      <p className="text-body">Conferences assigned to your account. Each conference is administered separately.</p>
      <ul className="flex flex-col gap-2">
        {usable.map((a) => (
          <li key={a.conferenceId}>
            <Link
              to={adminPath(a.slug!)}
              className="flex min-h-11 flex-col gap-1 rounded-card border border-border bg-surface p-4 hover:bg-hover sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="flex flex-col">
                <span className="font-semibold">{a.name ?? a.slug}</span>
                <span className="text-meta">
                  {formatConferenceDates({ startDate: a.startDate, endDate: a.endDate })} · /c/{a.slug}
                </span>
              </span>
              {a.status && <PublicationBadge status={a.status} />}
            </Link>
          </li>
        ))}
      </ul>
    </AdminFrame>
  )
}
