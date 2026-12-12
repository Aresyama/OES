import { NotebookPen, RotateCw, ShieldCheck, Star, UserX, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AttendeeCard } from '../../components/conference/AttendeeCard'
import { PrivateNoteEditor } from '../../components/conference/PrivateNoteEditor'
import { SignInRequired } from '../../components/conference/SignInRequired'
import { Alert } from '../../components/ui/Alert'
import { Button, ButtonLink } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/Headers'
import { SearchInput } from '../../components/ui/SearchInput'
import { Select } from '../../components/ui/Select'
import { Tabs } from '../../components/ui/Tabs'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { conferencePath, entityPath } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import { attendeeDisplayName, directoryInterests, searchProfiles } from '../../data/selectors'
import type { AttendeeProfile } from '../../data/types'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useDirectory, useOwnProfile, useSavedContacts, useSignInPrompt } from '../../state/contexts'

const copy = pageCopy.attendees
const savedText = pageCopy.savedPeople

/** Directory states other than results: guest, not verified, access ended, loading, failure. */
export function DirectoryAccessState() {
  const directory = useDirectory()
  const { storage } = useOwnProfile()
  const { openAccount } = useSignInPrompt()
  const conference = useConference()
  switch (directory.status) {
    case 'guest':
      return (
        <SignInRequired
          title={copy.guestTitle}
          description={storage === 'device' ? `${copy.guestDescription} ${copy.guestPrototype}` : copy.guestDescription}
          promptTitle={copy.signInPrompt}
        />
      )
    case 'ineligible':
      return (
        <EmptyState
          icon={<ShieldCheck size={24} />}
          title={copy.ineligibleTitle}
          description={copy.ineligibleText}
          action={
            <Button variant="secondary" onClick={openAccount}>
              Account and registration
            </Button>
          }
        />
      )
    case 'revoked':
      return (
        <EmptyState
          icon={<UserX size={24} />}
          title={copy.revokedTitle}
          description={copy.revokedText}
          action={
            <Link to={conferencePath(conference.slug, 'profile')} className="font-semibold text-brand underline underline-offset-4">
              Go to My Profile
            </Link>
          }
        />
      )
    case 'closed':
      return (
        <EmptyState
          icon={<Users size={24} />}
          title={copy.closedTitle}
          description={copy.closedText}
          action={
            <Link to={conferencePath(conference.slug, 'profile')} className="font-semibold text-brand underline underline-offset-4">
              Go to My Profile
            </Link>
          }
        />
      )
    case 'error':
      // A failed refresh hides earlier listings; they return only after a successful load.
      return (
        <ErrorState
          title={directory.lastUpdated ? copy.refreshErrorTitle : copy.errorTitle}
          description={copy.errorText}
          onRetry={directory.refresh}
          retryLabel={directory.refreshing ? 'Retrying…' : 'Retry'}
        />
      )
    case 'checking':
      return <LoadingState label="Loading the attendee directory" />
    default:
      return null
  }
}

export function AttendeesPage() {
  const conference = useConference()
  const { profile } = useOwnProfile()
  const directory = useDirectory()
  const saved = useSavedContacts()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [interest, setInterest] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const tab = params.get('view') === 'saved' ? 'saved' : 'all'
  useDocumentTitle(tab === 'saved' ? savedText.title : copy.title, conference.shortName)

  const { watch } = directory
  useEffect(() => watch(), [watch])

  const selectTab = (id: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (id === 'saved') next.set('view', 'saved')
        else next.delete('view')
        return next
      },
      { replace: true },
    )
  const savedProfiles = useMemo(() => directory.profiles.filter((p) => saved.contacts.has(p.id)), [directory.profiles, saved.contacts])
  const savedCount = saved.status === 'ready' ? savedProfiles.length : null

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={copy.title} description={copy.intro} />

      {directory.status !== 'ready' ? (
        <DirectoryAccessState />
      ) : (
        <>
          <Alert tone="info">
            <p>{copy.privacy}</p>
            <p className="mt-1">
              Your profile is {profile?.directoryOptIn ? 'included in the directory' : 'not included in the directory'}.{' '}
              <Link to={conferencePath(conference.slug, 'profile')} className="font-semibold underline underline-offset-2">
                Manage in My Profile
              </Link>
            </p>
          </Alert>
          <Tabs
            label="Attendee lists"
            selectedId={tab}
            onSelect={selectTab}
            items={[
              {
                id: 'all',
                label: `All Attendees (${directory.profiles.length})`,
                // A note being edited is kept on screen until it is saved or canceled.
                disabled: editingId !== null,
                content: (
                  <DirectoryList
                    profiles={directory.profiles}
                    query={query}
                    interest={interest}
                    onQuery={setQuery}
                    onInterest={setInterest}
                    ownId={profile?.id ?? null}
                  />
                ),
              },
              {
                id: 'saved',
                label: savedCount === null ? 'Saved People' : `Saved People (${savedCount})`,
                content: (
                  <SavedPeopleList
                    profiles={savedProfiles}
                    query={query}
                    interest={interest}
                    onQuery={setQuery}
                    onInterest={setInterest}
                    editingId={editingId}
                    onEdit={setEditingId}
                    onBrowse={() => selectTab('all')}
                  />
                ),
              },
            ]}
          />
        </>
      )}
    </div>
  )
}

interface FilterProps {
  query: string
  interest: string
  onQuery: (value: string) => void
  onInterest: (value: string) => void
}

function Filters({ label, placeholder, interests, query, interest, onQuery, onInterest, disabled }: FilterProps & {
  label: string
  placeholder: string
  interests: string[]
  disabled?: boolean
}) {
  return (
    <div role="search" aria-label={label} className="grid gap-3 rounded-card border border-border bg-surface p-4 md:grid-cols-[2fr_1fr]">
      <SearchInput label={label} hideLabel={false} placeholder={placeholder} value={query} disabled={disabled} onChange={(e) => onQuery(e.target.value)} />
      <Select
        label="Interest"
        placeholder="All interests"
        value={interest}
        disabled={disabled}
        options={interests.map((i) => ({ value: i, label: i }))}
        onChange={(e) => onInterest(e.target.value)}
      />
    </div>
  )
}

function ResultBar({ shown, total, noun, filtered, onClear }: { shown: number; total: number; noun: [string, string]; filtered: boolean; onClear: () => void }) {
  const directory = useDirectory()
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p role="status" className="text-meta">
        {filtered ? `${shown} of ${total} ${noun[1]} match` : `${shown} ${shown === 1 ? noun[0] : noun[1]}`}
      </p>
      <div className="flex gap-2">
        {filtered && (
          <Button variant="secondary" size="sm" onClick={onClear}>
            {copy.clearFilters}
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          icon={<RotateCw aria-hidden="true" size={16} />}
          onClick={directory.refresh}
          disabled={directory.refreshing}
        >
          {directory.refreshing ? 'Refreshing…' : 'Refresh'}
        </Button>
      </div>
    </div>
  )
}

function NoMatch({ onClear }: { onClear: () => void }) {
  return (
    <EmptyState
      icon={<Users size={24} />}
      title={copy.noMatchTitle}
      description={copy.noMatchText}
      action={
        <Button variant="secondary" onClick={onClear}>
          {copy.clearFilters}
        </Button>
      }
    />
  )
}

function DirectoryList({ profiles, ownId, ...filters }: FilterProps & { profiles: AttendeeProfile[]; ownId: string | null }) {
  const { query, interest, onQuery, onInterest } = filters
  const interests = useMemo(() => directoryInterests(profiles), [profiles])
  const results = useMemo(() => searchProfiles(profiles, query, interest || null), [profiles, query, interest])
  const filtered = query.trim() !== '' || interest !== ''
  const clear = () => {
    onQuery('')
    onInterest('')
  }
  if (profiles.length === 0) return <EmptyState icon={<Users size={24} />} title={copy.noneTitle} description={copy.noneText} />
  return (
    <div className="flex flex-col gap-4">
      <Filters label="Search attendees" placeholder={copy.searchPlaceholder} interests={interests} {...filters} />
      <ResultBar shown={results.length} total={profiles.length} noun={['attendee', 'attendees']} filtered={filtered} onClear={clear} />
      {results.length === 0 ? (
        <NoMatch onClear={clear} />
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          {results.map((p) => (
            <li key={p.id} className="min-w-0">
              <AttendeeCard profile={p} isOwn={p.id === ownId} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SavedPeopleList({
  profiles,
  editingId,
  onEdit,
  onBrowse,
  ...filters
}: FilterProps & { profiles: AttendeeProfile[]; editingId: string | null; onEdit: (id: string | null) => void; onBrowse: () => void }) {
  const saved = useSavedContacts()
  const { query, interest, onQuery, onInterest } = filters
  const interests = useMemo(() => directoryInterests(profiles), [profiles])
  // The owner's own notes are searched here only, never in the shared directory.
  const results = useMemo(() => {
    const found = searchProfiles(profiles, query, interest || null, (p) => saved.contacts.get(p.id)?.note ?? null)
    const editing = editingId ? profiles.find((p) => p.id === editingId) : undefined
    return editing && !found.includes(editing) ? [...found, editing] : found
  }, [profiles, query, interest, saved.contacts, editingId])
  const filtered = query.trim() !== '' || interest !== ''
  const clear = () => {
    onQuery('')
    onInterest('')
  }

  let body
  if (saved.status === 'error') {
    body = <ErrorState title={savedText.errorTitle} description={copy.errorText} onRetry={saved.refresh} />
  } else if (saved.status !== 'ready') {
    body = <LoadingState label="Loading your saved people" />
  } else if (profiles.length === 0) {
    body = (
      <EmptyState
        icon={<Star size={24} />}
        title={savedText.emptyTitle}
        description={savedText.emptyText}
        action={
          <Button variant="secondary" onClick={onBrowse}>
            Browse attendees
          </Button>
        }
      />
    )
  } else {
    body = (
      <>
        <Filters
          label="Search saved people"
          placeholder={savedText.searchPlaceholder}
          interests={interests}
          disabled={editingId !== null}
          {...filters}
        />
        <ResultBar shown={results.length} total={profiles.length} noun={['saved person', 'saved people']} filtered={filtered} onClear={clear} />
        {results.length === 0 ? (
          <NoMatch onClear={clear} />
        ) : (
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            {results.map((p) => (
              <li key={p.id} className="min-w-0">
                <SavedPersonCard profile={p} editing={editingId === p.id} locked={editingId !== null && editingId !== p.id} onEdit={onEdit} />
              </li>
            ))}
          </ul>
        )}
      </>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="info">{savedText.privacy}</Alert>
      {body}
    </div>
  )
}

function SavedPersonCard({
  profile,
  editing,
  locked,
  onEdit,
}: {
  profile: AttendeeProfile
  editing: boolean
  locked: boolean
  onEdit: (id: string | null) => void
}) {
  const conference = useConference()
  const saved = useSavedContacts()
  const entry = saved.contacts.get(profile.id)
  const name = attendeeDisplayName(profile)
  const editorId = `note-editor-${profile.id}`
  const [done, setDone] = useState<string | null>(null)
  return (
    <AttendeeCard profile={profile} isOwn={false}>
      <div className="flex flex-col gap-3 border-t border-border px-4 py-3">
        {entry?.note && (
          <p className="flex items-center gap-1.5 text-meta">
            <NotebookPen aria-hidden="true" size={16} />
            <span>You have a private note</span>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <ButtonLink variant="secondary" size="sm" to={entityPath.attendee(conference.slug, profile.id)}>
            View profile<span className="sr-only">: {name}</span>
          </ButtonLink>
          {entry && !editing && (
            <Button
              variant="secondary"
              size="sm"
              aria-expanded={false}
              aria-controls={editorId}
              disabled={locked}
              onClick={() => {
                setDone(null)
                onEdit(profile.id)
              }}
            >
              {entry.note ? 'Edit note' : 'Add note'}
              <span className="sr-only">: {name}</span>
            </Button>
          )}
        </div>
        {done && !editing && <p className="text-meta" role="status">{done}</p>}
        {editing && entry && (
          <div id={editorId}>
            <PrivateNoteEditor
              profileId={profile.id}
              name={name}
              contact={entry}
              onClose={(result) => {
                onEdit(null)
                setDone(result === 'saved' ? 'Private note saved.' : result === 'deleted' ? 'Private note deleted.' : null)
              }}
            />
          </div>
        )}
      </div>
    </AttendeeCard>
  )
}
