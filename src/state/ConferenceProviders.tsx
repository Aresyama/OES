import { serviceProblem } from '../content/serviceCopy'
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
import { prototypeDataSource, visibleDirectoryProfiles, type ConferenceDataSource, type DirectoryViewer } from '../data/dataSource'
import { DirectoryProvider } from '../directory/DirectoryProvider'
import { SavedContactsProvider } from '../directory/SavedContactsProvider'
import { createMemorySavedContacts, type SavedContact } from '../directory/savedContactsApi'
import { LiveProfileProvider } from '../profile/LiveProfileProvider'
import { createSupabaseDataSource } from '../data/supabaseDataSource'
import { getSupabaseClient } from '../lib/supabase'
import { compareSessions, findConflicts, type ContentIndex } from '../data/selectors'
import { useLiveAuth } from '../auth/LiveAuthContext'
import { ConferenceUnavailable } from '../pages/StandaloneNotFoundPage'
import { useContentSnapshot } from './useContentSnapshot'
import { OfflineProvider } from '../offline/OfflineProvider'
import { LiveSpeakerLinkProvider } from '../speaker/LiveSpeakerLinkProvider'
import type { OfflineSnapshot } from '../offline/snapshot'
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
  type ProfileValue,
  type ProfileWriteResult,
  SignInPromptContext,
  useAnnounce,
  useDemoAuth,
  useOwnProfile,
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

function ConferenceDataProvider({
  conference,
  offline,
  children,
}: {
  conference: ConferenceConfig
  offline: OfflineSnapshot | null
  children: ReactNode
}) {
  const conferenceId = conference.id
  const userId = useLiveAuth()?.user?.id ?? null
  const fallback = useMemo(
    () => (offline && offline.conferenceId === conferenceId ? { content: offline.content, savedAt: new Date(offline.savedAt) } : null),
    [offline, conferenceId],
  )
  const snapshot = useContentSnapshot({
    source: activeDataSource,
    conferenceId,
    contextKey: userId ?? 'anonymous',
    autoRefresh: appMode === 'live',
    fallback,
  })
  const { lastUpdated, stale, offlineSavedAt, refreshing, refresh } = snapshot
  const status = useMemo(
    () => ({ lastUpdated, stale, offlineSavedAt, refreshing, refresh }),
    [lastUpdated, stale, offlineSavedAt, refreshing, refresh],
  )
  const liveLoadedAt = snapshot.status === 'ready' && !offlineSavedAt ? lastUpdated : null

  // The conference became reachable again: load live content now.
  const reconnected = offline === null
  useEffect(() => {
    if (reconnected && offlineSavedAt) refresh()
  }, [reconnected, offlineSavedAt, refresh])

  if (snapshot.status === 'unavailable') {
    return (
      <OfflineProvider conference={conference} liveLoadedAt={null} unavailable>
        <ConferenceUnavailable />
      </OfflineProvider>
    )
  }
  if (snapshot.status === 'error') {
    return (
      <main className="mx-auto max-w-xl px-6 py-12">
        <ErrorState {...serviceProblem()} onRetry={refresh} />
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
      <OfflineProvider conference={conference} liveLoadedAt={liveLoadedAt} unavailable={false}>
        <ConferenceDataContext.Provider value={snapshot.index}>{children}</ConferenceDataContext.Provider>
      </OfflineProvider>
    </ContentStatusContext.Provider>
  )
}

type StoredDemoProfile = AttendeeProfile | { deleted: true }

/** Prototype: the demo account's fictional profile, stored only in this browser. */
function DemoProfileProvider({ conferenceId, children }: { conferenceId: string; children: ReactNode }) {
  const { user } = useDemoAuth()
  const [stored, setStored] = useStoredValue<StoredDemoProfile>(user ? profileKey(conferenceId, user.id) : null)
  const [version, setVersion] = useState(0)
  const profile = !user || (stored && 'deleted' in stored) ? null : ((stored as AttendeeProfile | null) ?? defaultDemoProfile(conferenceId))

  const value = useMemo<ProfileValue>(() => {
    const write = (next: StoredDemoProfile | null): Promise<ProfileWriteResult> => {
      if (!user) return Promise.resolve({ ok: false, reason: 'stale' })
      setStored(next)
      setVersion((v) => v + 1)
      return Promise.resolve({ ok: true })
    }
    const base = profile ?? { ...defaultDemoProfile(conferenceId), directoryOptIn: false, showPublicEmail: false }
    return {
      status: user ? 'ready' : 'guest',
      profile,
      identity: user ? `${conferenceId}:${user.id}` : '',
      pending: false,
      stale: false,
      refresh: () => {},
      // As in the database, a changed contact email is never shared without a new consent.
      saveDetails: (changes) =>
        write({
          ...base,
          ...changes,
          showPublicEmail: base.showPublicEmail && (changes.publicEmail === undefined || changes.publicEmail === base.publicEmail),
        }),
      setDirectoryConsent: (enabled) =>
        profile ? write({ ...profile, directoryOptIn: enabled, showPublicEmail: enabled && profile.showPublicEmail }) : write(null),
      setEmailConsent: (enabled) =>
        profile ? write({ ...profile, showPublicEmail: enabled && profile.directoryOptIn && Boolean(profile.publicEmail) }) : write(null),
      deleteProfile: () => write({ deleted: true }),
      version,
      storage: 'device',
      reset: () => write(null),
    }
  }, [user, profile, conferenceId, setStored, version])
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
}

function DemoDirectoryProvider({ conferenceId, children }: { conferenceId: string; children: ReactNode }) {
  const { user } = useDemoAuth()
  const { profile, version } = useOwnProfile()
  const viewer = useMemo<DirectoryViewer>(
    () => (user ? { kind: 'attendee', userId: user.id, ownProfile: profile } : { kind: 'guest' }),
    [user, profile],
  )
  // Demo Saved People: fictional entries kept in memory for this demo sign-in only.
  const userId = user?.id ?? null
  // One in-memory map per demo sign-in and conference.
  const entries = useMemo(() => (userId && conferenceId ? new Map<string, SavedContact>() : null), [userId, conferenceId])
  const savedApi = useMemo(() => {
    if (!entries) return null
    const visible = new Set(visibleDirectoryProfiles(getPrototypeDataset(conferenceId)?.attendees ?? [], profile).map((p) => p.id))
    return createMemorySavedContacts(entries, (id) => visible.has(id), profile?.id ?? null)
  }, [entries, profile, conferenceId])
  return (
    <DirectoryProvider
      source={() => prototypeDataSource}
      conferenceId={conferenceId}
      viewer={viewer}
      eligibility={user ? 'eligible' : 'checking'}
      ownVersion={version}
      onDenied={noop}
    >
      <SavedContactsProvider api={savedApi} conferenceId={conferenceId} userId={userId} storage="device">
        {children}
      </SavedContactsProvider>
    </DirectoryProvider>
  )
}

const noop = () => {}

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
 * Conference-scoped providers: clock, content, own profile, directory, agenda
 * and sign-in prompts. Live mode replaces the demo account, demo profile and
 * local agenda with real sign-in, conference access and Supabase data; the
 * prototype's browser storage is never used for live data.
 */
export function ConferenceProviders({
  conference,
  offline = null,
  children,
}: {
  conference: ConferenceConfig
  /** Saved public information, when the conference could not be reached. */
  offline?: OfflineSnapshot | null
  children: ReactNode
}) {
  const account =
    appMode === 'live' ? (
      <ConferenceAccessProvider conferenceId={conference.id}>
        <LiveProfileProvider conferenceId={conference.id} source={activeDataSource}>
          <LiveSpeakerLinkProvider conferenceId={conference.id}>
            <LiveAccountProvider conference={conference}>{children}</LiveAccountProvider>
          </LiveSpeakerLinkProvider>
        </LiveProfileProvider>
      </ConferenceAccessProvider>
    ) : (
      <DemoProfileProvider conferenceId={conference.id}>
        <DemoDirectoryProvider conferenceId={conference.id}>
          <WithIndex conference={conference}>{children}</WithIndex>
        </DemoDirectoryProvider>
      </DemoProfileProvider>
    )
  return (
    <ClockProvider conferenceId={conference.id}>
      <ConferenceDataProvider conference={conference} offline={offline}>
        {account}
      </ConferenceDataProvider>
    </ClockProvider>
  )
}
