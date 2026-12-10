import { Mic, RotateCw, ShieldCheck, UserX, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { SignInRequired } from '../../components/conference/SignInRequired'
import { Alert } from '../../components/ui/Alert'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/Headers'
import { SearchInput } from '../../components/ui/SearchInput'
import { Select } from '../../components/ui/Select'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { conferencePath, entityPath } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import { attendeeDisplayName, directoryInterests, searchProfiles } from '../../data/selectors'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useConferenceData, useDirectory, useOwnProfile, useSignInPrompt } from '../../state/contexts'

const copy = pageCopy.attendees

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
  const index = useConferenceData()
  const { profile } = useOwnProfile()
  const directory = useDirectory()
  const [query, setQuery] = useState('')
  const [interest, setInterest] = useState('')
  useDocumentTitle(copy.title, conference.shortName)

  const { watch } = directory
  useEffect(() => watch(), [watch])

  const interests = useMemo(() => directoryInterests(directory.profiles), [directory.profiles])
  const results = useMemo(() => searchProfiles(directory.profiles, query, interest || null), [directory.profiles, query, interest])
  const filtered = query.trim() !== '' || interest !== ''
  const clear = () => {
    setQuery('')
    setInterest('')
  }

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

          {directory.profiles.length === 0 ? (
            <EmptyState icon={<Users size={24} />} title={copy.noneTitle} description={copy.noneText} />
          ) : (
            <>
              <div role="search" aria-label="Search attendees" className="grid gap-3 rounded-card border border-border bg-surface p-4 md:grid-cols-[2fr_1fr]">
                <SearchInput
                  label="Search attendees"
                  hideLabel={false}
                  placeholder={copy.searchPlaceholder}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <Select
                  label="Interest"
                  placeholder="All interests"
                  value={interest}
                  options={interests.map((i) => ({ value: i, label: i }))}
                  onChange={(e) => setInterest(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="status" className="text-meta">
                  {filtered
                    ? `${results.length} of ${directory.profiles.length} attendees match`
                    : `${results.length} ${results.length === 1 ? 'attendee' : 'attendees'}`}
                </p>
                <div className="flex gap-2">
                  {filtered && (
                    <Button variant="secondary" size="sm" onClick={clear}>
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

              {results.length === 0 ? (
                <EmptyState
                  icon={<Users size={24} />}
                  title={copy.noMatchTitle}
                  description={copy.noMatchText}
                  action={
                    <Button variant="secondary" onClick={clear}>
                      {copy.clearFilters}
                    </Button>
                  }
                />
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {results.map((p) => (
                    <li key={p.id}>
                      <Link
                        to={entityPath.attendee(conference.slug, p.id)}
                        className="flex h-full items-start gap-3 rounded-card border border-border bg-surface p-4 shadow-card hover:bg-hover"
                      >
                        <Avatar name={attendeeDisplayName(p)} decorative />
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className="text-card-heading break-words">
                            {attendeeDisplayName(p)}
                            {p.id === profile?.id && <span className="text-meta"> (you)</span>}
                          </span>
                          {p.speakerId && index.speakersById.has(p.speakerId) && (
                            <span>
                              <Badge tone="info" icon={<Mic aria-hidden="true" size={14} />}>
                                Speaker
                              </Badge>
                            </span>
                          )}
                          {(p.title || p.organization) && (
                            <span className="text-meta break-words">{[p.title, p.organization].filter(Boolean).join(', ')}</span>
                          )}
                          {p.interests.length > 0 && (
                            <span className="flex flex-wrap gap-1.5 pt-1">
                              {p.interests.map((i) => (
                                <Badge key={i} tone="brand">
                                  {i}
                                </Badge>
                              ))}
                            </span>
                          )}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
