import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../components/ui/Button'
import { Dialog } from '../components/ui/Dialog'
import { ErrorState, LoadingState } from '../components/ui/States'
import { conferencePath } from '../conference/paths'
import type { ConferenceConfig } from '../conference/types'
import { ConferenceAccessProvider } from '../access/ConferenceAccess'
import { LiveAccountProvider } from '../auth/LiveAccountDialogs'
import { appMode, sampleDataNotice } from '../config/appMode'
import { prototypeDataSource, type ConferenceDataSource } from '../data/dataSource'
import { createSupabaseDataSource } from '../data/supabaseDataSource'
import { getSupabaseClient } from '../lib/supabase'
import { compareSessions, findConflicts, type ContentIndex } from '../data/selectors'
import { useLiveAuth } from '../auth/LiveAuthContext'
import { ConferenceUnavailable } from '../pages/StandaloneNotFoundPage'
import { useContentSnapshot } from './useContentSnapshot'
import type { AttendeeProfile, Session } from '../data/types'
import {
  defaultDemoProfile,
  DEMO_USER,
  getPrototypeDataset,
  prototypeToolsEnabled,
} from '../prototype/prototypeConfig'
import {
  addAgendaEntry,
  agendaKey,
  clockPreviewKey,
  profileKey,
  removeAgendaEntry,
  saveAgendaEntries,
} from './agendaStorage'
import {
  AgendaContext,
  type AgendaValue,
  ClockContext,
  ConferenceDataContext,
  ContentStatusContext,
  ProfileContext,
  SignInPromptContext,
  useAnnounce,
  useDemoAuth,
} from './contexts'
import { useStoredValue } from './localStore'
import type { PersonalAgendaEntry } from '../data/types'

function ClockProvider({ conferenceId, children }: { conferenceId: string; children: ReactNode }) {
  const moments = useMemo(
    () => (prototypeToolsEnabled ? (getPrototypeDataset(conferenceId)?.previewMoments ?? []) : []),
    [conferenceId],
  )
  const [previewId, setPreviewId] = useStoredValue<string>(prototypeToolsEnabled ? clockPreviewKey : null)
  const [realNow, setRealNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setRealNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const preview = moments.find((m) => m.id === previewId) ?? null
  const value = useMemo(
    () => ({
      now: preview ? new Date(preview.iso) : realNow,
      previewId: preview?.id ?? null,
      moments,
      setPreviewId,
    }),
    [preview, realNow, moments, setPreviewId],
  )
  return <ClockContext.Provider value={value}>{children}</ClockContext.Provider>
}

const liveDataSources = new WeakMap<object, ConferenceDataSource>()

/** The prototype source in prototype mode; Supabase (RLS-protected) in live mode. */
function activeDataSource(): ConferenceDataSource {
  if (appMode !== 'live') return prototypeDataSource
  const client = getSupabaseClient()
  if (!client) throw new Error('Supabase is not configured')
  let source = liveDataSources.get(client)
  if (!source) {
    source = createSupabaseDataSource(client, sampleDataNotice)
    liveDataSources.set(client, source)
  }
  return source
}

function ConferenceDataProvider({ conferenceId, children }: { conferenceId: string; children: ReactNode }) {
  const userId = useLiveAuth()?.user?.id ?? null
  const snapshot = useContentSnapshot({
    source: activeDataSource,
    conferenceId,
    contextKey: userId ?? 'anonymous',
    autoRefresh: appMode === 'live',
  })
  const { lastUpdated, stale, refreshing, refresh } = snapshot
  const status = useMemo(() => ({ lastUpdated, stale, refreshing, refresh }), [lastUpdated, stale, refreshing, refresh])

  if (snapshot.status === 'unavailable') return <ConferenceUnavailable />
  if (snapshot.status === 'error') {
    return (
      <main className="mx-auto max-w-xl px-6 py-12">
        <ErrorState
          title="The conference could not be loaded"
          description="Check your connection and try again."
          onRetry={refresh}
        />
      </main>
    )
  }
  if (!snapshot.index) {
    return (
      <main className="mx-auto max-w-xl px-6 py-12">
        <LoadingState label="Loading conference" />
      </main>
    )
  }
  return (
    <ContentStatusContext.Provider value={status}>
      <ConferenceDataContext.Provider value={snapshot.index}>{children}</ConferenceDataContext.Provider>
    </ContentStatusContext.Provider>
  )
}

function ProfileProvider({ conferenceId, children }: { conferenceId: string; children: ReactNode }) {
  const { user } = useDemoAuth()
  const [stored, setStored] = useStoredValue<AttendeeProfile>(user ? profileKey(conferenceId, user.id) : null)
  const value = useMemo(
    () => ({
      profile: user ? (stored ?? defaultDemoProfile(conferenceId)) : null,
      save: (profile: AttendeeProfile) => setStored(profile),
      reset: () => setStored(null),
    }),
    [user, stored, setStored, conferenceId],
  )
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
}

interface PromptState {
  title: string
  description: string
  onSignedIn?: (userId: string) => void
}

function AgendaAndAccountProvider({ conference, index, children }: { conference: ConferenceConfig; index: ContentIndex; children: ReactNode }) {
  const { user, enabled, signIn, signOut } = useDemoAuth()
  const announce = useAnnounce()
  const navigate = useNavigate()
  const conferenceId = conference.id
  const [entries] = useStoredValue<PersonalAgendaEntry[]>(user ? agendaKey(conferenceId, user.id) : null)
  const [prompt, setPrompt] = useState<PromptState | null>(null)
  const [accountOpen, setAccountOpen] = useState(false)

  const sessions = useMemo(
    () =>
      user
        ? (entries ?? [])
            .map((e) => index.sessionsById.get(e.sessionId))
            .filter((s): s is Session => Boolean(s))
            .sort(compareSessions)
        : [],
    [entries, index, user],
  )
  const sessionIds = useMemo(() => (user ? new Set(sessions.map((s) => s.id)) : null), [sessions, user])
  const conflicts = useMemo(() => findConflicts(sessions), [sessions])

  const requestSignIn = useCallback((options: PromptState) => setPrompt(options), [])

  const toggle = useCallback(
    (session: Session) => {
      const add = (userId: string) => {
        const overlapping = sessions.filter(
          (s) => s.id !== session.id && Date.parse(s.startsAt) < Date.parse(session.endsAt) && Date.parse(session.startsAt) < Date.parse(s.endsAt),
        )
        addAgendaEntry(conferenceId, userId, session.id)
        announce(
          `Added ${session.title} to My Agenda.` +
            (overlapping.length ? ` It overlaps with ${overlapping.map((s) => s.title).join(', ')}.` : ''),
        )
      }
      if (!user) {
        requestSignIn({
          title: 'Sign in to create your personal agenda.',
          description: 'Saving sessions requires an account. In this prototype you can use a simulated demo sign-in.',
          onSignedIn: add,
        })
        return
      }
      if (sessionIds?.has(session.id)) {
        removeAgendaEntry(conferenceId, user.id, session.id)
        announce(`Removed ${session.title} from My Agenda.`)
      } else if (session.scheduleStatus !== 'canceled') {
        add(user.id)
      }
    },
    [user, sessionIds, sessions, conferenceId, announce, requestSignIn],
  )

  const unavailableIds = useMemo(
    () => (user ? (entries ?? []).map((e) => e.sessionId).filter((id) => !index.sessionsById.has(id)) : []),
    [entries, index, user],
  )

  const agendaValue = useMemo<AgendaValue>(
    () => ({
      status: user ? 'ready' : 'guest',
      sessionIds,
      sessions,
      unavailableIds,
      conflicts,
      isSaved: (id: string) => Boolean(sessionIds?.has(id)),
      isPending: () => false,
      toggle,
      remove: (id: string) => {
        if (user) removeAgendaEntry(conferenceId, user.id, id)
      },
      clear: () => {
        if (user) saveAgendaEntries(conferenceId, user.id, [])
      },
      refresh: () => {},
      failure: null,
      stale: false,
      lastUpdated: null,
      storage: 'device',
    }),
    [sessionIds, sessions, unavailableIds, conflicts, toggle, user, conferenceId],
  )

  const promptValue = useMemo(() => ({ requestSignIn, openAccount: () => setAccountOpen(true) }), [requestSignIn])

  const completeDemoSignIn = () => {
    prompt?.onSignedIn?.(DEMO_USER.id)
    signIn()
    setPrompt(null)
    if (!prompt?.onSignedIn) announce(`Signed in as demo attendee ${DEMO_USER.displayName}.`)
  }

  return (
    <SignInPromptContext.Provider value={promptValue}>
      <AgendaContext.Provider value={agendaValue}>{children}</AgendaContext.Provider>

      <Dialog
        open={prompt !== null}
        onClose={() => setPrompt(null)}
        title={prompt?.title ?? ''}
        description={
          enabled ? (
            <>
              <p>{prompt?.description}</p>
              <p className="mt-2 text-secondary">
                Demo sign-in uses the fictional attendee {DEMO_USER.displayName}. No email, password or personal
                information is requested.
              </p>
            </>
          ) : (
            'Sign-in is not available yet.'
          )
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setPrompt(null)}>
              Cancel
            </Button>
            {enabled && <Button onClick={completeDemoSignIn}>Demo sign-in</Button>}
          </>
        }
      />

      <Dialog
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        title="Account"
        description={
          !enabled
            ? 'Sign-in is not available yet.'
            : user
              ? 'You are using a simulated demo account. Changes are stored only in this browser.'
              : 'This prototype uses a simulated demo sign-in. No email, password or personal information is requested.'
        }
        footer={
          enabled && user ? (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setAccountOpen(false)
                  navigate(conferencePath(conference.slug, 'profile'))
                }}
              >
                My profile
              </Button>
              <Button
                onClick={() => {
                  signOut()
                  setAccountOpen(false)
                  announce('Signed out of the demo account.')
                }}
              >
                Sign out of demo
              </Button>
            </>
          ) : enabled ? (
            <>
              <Button variant="secondary" onClick={() => setAccountOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  signIn()
                  setAccountOpen(false)
                  announce(`Signed in as demo attendee ${DEMO_USER.displayName}.`)
                }}
              >
                Demo sign-in
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setAccountOpen(false)}>
              Close
            </Button>
          )
        }
      >
        {enabled && user && (
          <div className="flex items-center gap-3 rounded-card bg-brand-subtle p-3">
            <Avatar name={user.displayName} decorative />
            <div>
              <p className="text-card-heading">{user.displayName}</p>
              <p className="text-meta">Demo attendee (simulated)</p>
            </div>
          </div>
        )}
      </Dialog>
    </SignInPromptContext.Provider>
  )
}

function WithIndex({ conference, children }: { conference: ConferenceConfig; children: ReactNode }) {
  return (
    <ConferenceDataContext.Consumer>
      {(index) =>
        index ? (
          <AgendaAndAccountProvider conference={conference} index={index}>
            {children}
          </AgendaAndAccountProvider>
        ) : null
      }
    </ConferenceDataContext.Consumer>
  )
}

/**
 * Conference-scoped providers: clock, content, own profile, agenda and sign-in
 * prompts. Live mode replaces the demo account and local agenda with real
 * sign-in and conference access; personal data stays unconnected until later phases.
 */
export function ConferenceProviders({ conference, children }: { conference: ConferenceConfig; children: ReactNode }) {
  const account =
    appMode === 'live' ? (
      <ConferenceAccessProvider conferenceId={conference.id}>
        <LiveAccountProvider conference={conference}>{children}</LiveAccountProvider>
      </ConferenceAccessProvider>
    ) : (
      <WithIndex conference={conference}>{children}</WithIndex>
    )
  return (
    <ClockProvider conferenceId={conference.id}>
      <ConferenceDataProvider conferenceId={conference.id}>
        <ProfileProvider conferenceId={conference.id}>{account}</ProfileProvider>
      </ConferenceDataProvider>
    </ClockProvider>
  )
}
