import { ShieldCheck, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { SignInRequired } from '../../components/conference/SignInRequired'
import { Alert } from '../../components/ui/Alert'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/Headers'
import { SearchInput } from '../../components/ui/SearchInput'
import { Select } from '../../components/ui/Select'
import { EmptyState, LoadingState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { conferencePath, entityPath } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import { attendeeDisplayName, searchProfiles } from '../../data/selectors'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useOwnProfile } from '../../state/contexts'
import { useDirectory } from '../../state/useDirectory'

export function AttendeesPage() {
  const conference = useConference()
  const { profile } = useOwnProfile()
  const directory = useDirectory()
  const [query, setQuery] = useState('')
  const [interest, setInterest] = useState('')
  const copy = pageCopy.attendees
  useDocumentTitle(copy.title, conference.shortName)

  if (directory.status === 'guest') {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={copy.title} description={copy.intro} />
        <SignInRequired title={copy.guestTitle} description={copy.guestDescription} promptTitle="Sign in to view the attendee directory." />
      </div>
    )
  }

  const interests = [...new Set(directory.profiles.flatMap((p) => p.interests))].sort()
  const results = searchProfiles(directory.profiles, query, interest || null)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={copy.title} description={copy.intro} />
      <Alert tone="info">
        <p>{copy.privacy}</p>
        <p className="mt-1">
          Your profile is {profile?.directoryOptIn ? 'listed' : 'not listed'}.{' '}
          <Link to={conferencePath(conference.slug, 'profile')} className="font-semibold underline underline-offset-2">
            Manage in My Profile
          </Link>
        </p>
      </Alert>
      <p className="flex items-center gap-2 text-meta">
        <ShieldCheck aria-hidden="true" size={16} /> All directory profiles in this prototype are fictional.
      </p>

      <div role="search" aria-label="Search attendees" className="grid gap-3 rounded-card border border-border bg-surface p-4 md:grid-cols-[2fr_1fr]">
        <SearchInput
          label="Search attendees"
          hideLabel={false}
          placeholder="Name, organization, title or interest"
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

      {directory.status === 'loading' ? (
        <LoadingState label="Loading directory" />
      ) : (
        <>
          <p role="status" className="text-meta">
            {results.length} {results.length === 1 ? 'attendee' : 'attendees'}
          </p>
          {results.length === 0 ? (
            <EmptyState
              icon={<Users size={24} />}
              title="No attendees found"
              description="Try a different name, organization, title or interest."
              action={
                <Button variant="secondary" onClick={() => { setQuery(''); setInterest('') }}>
                  Clear search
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
                      <span className="text-card-heading">
                        {attendeeDisplayName(p)}
                        {p.id === profile?.id && <span className="text-meta"> (you)</span>}
                      </span>
                      <span className="text-meta">{[p.title, p.organization].filter(Boolean).join(', ')}</span>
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
    </div>
  )
}
