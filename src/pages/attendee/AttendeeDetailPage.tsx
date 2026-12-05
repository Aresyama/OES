import { UserX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { AttendeeProfileView } from '../../components/conference/AttendeeProfileView'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { conferencePath } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import { attendeeDisplayName } from '../../data/selectors'
import type { AttendeeProfile } from '../../data/types'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useDirectory, useOwnProfile } from '../../state/contexts'
import { DirectoryAccessState } from './AttendeesPage'
import { BackLink } from './shared'

const copy = pageCopy.attendees

type Lookup = { id: string; attempt: number; at: number; result: 'ok' | 'unavailable' | 'error' | 'denied'; profile: AttendeeProfile | null }

/**
 * A single directory listing. Opening the route always revalidates it with
 * the database; afterwards each successful directory refresh updates or
 * hides it. Withdrawn, revoked, unknown and inaccessible profiles all show
 * the same message, so the page never reveals that a private profile exists.
 */
export function AttendeeDetailPage() {
  const conference = useConference()
  const { attendeeId = '' } = useParams()
  const directory = useDirectory()
  const { storage } = useOwnProfile()
  const [lookup, setLookup] = useState<Lookup | null>(null)
  const [attempt, setAttempt] = useState(0)
  const { watch, lookup: fetchOne, status } = directory
  const back = conferencePath(conference.slug, 'attendees')

  useEffect(() => watch(), [watch])

  const canLookup = status === 'ready' || status === 'checking'
  useEffect(() => {
    if (!canLookup) return
    let active = true
    fetchOne(attendeeId).then((r) => {
      if (active) {
        setLookup({ id: attendeeId, attempt, at: Date.now(), result: r.status, profile: r.status === 'ok' ? r.profile : null })
      }
    })
    return () => {
      active = false
    }
  }, [attendeeId, attempt, fetchOne, canLookup])

  const current = lookup && lookup.id === attendeeId && lookup.attempt === attempt ? lookup : null
  // A directory refresh newer than the lookup decides what is shown.
  const refreshed = current && directory.status === 'ready' && directory.lastUpdated && directory.lastUpdated.getTime() > current.at
  const profile = refreshed ? (directory.profiles.find((p) => p.id === attendeeId) ?? null) : (current?.profile ?? null)
  const result = refreshed ? (profile ? 'ok' : 'unavailable') : current?.result

  useDocumentTitle(profile && result === 'ok' ? attendeeDisplayName(profile) : 'Attendee', conference.shortName)

  let body
  if (!canLookup) body = <DirectoryAccessState />
  else if (!result || result === 'denied') body = <LoadingState label="Loading profile" />
  else if (result === 'error') {
    body = <ErrorState title={copy.loadProfileError} description={copy.errorText} onRetry={() => setAttempt((a) => a + 1)} />
  } else if (result === 'unavailable' || !profile) {
    body = <EmptyState icon={<UserX size={24} />} title={copy.unavailableTitle} description={copy.unavailableText} headingLevel={1} />
  } else {
    body = (
      <>
        <Card>
          <AttendeeProfileView profile={profile} />
        </Card>
        <p className="text-meta">
          {storage === 'device'
            ? 'Fictional sample profile. Contact details are shown only when an attendee chooses to share them.'
            : 'Shared by this attendee for verified conference attendees. Contact details appear only when the attendee chooses to share them.'}
        </p>
      </>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink to={back} label="Back to attendees" />
      {body}
    </div>
  )
}
