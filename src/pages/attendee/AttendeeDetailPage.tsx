import { Mic, NotebookPen, UserX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { AttendeeProfileView } from '../../components/conference/AttendeeProfileView'
import { PrivateNoteEditor } from '../../components/conference/PrivateNoteEditor'
import { noteCopy } from '../../content/savedPeopleCopy'
import { SaveStarButton } from '../../components/conference/SaveStarButton'
import { SessionCard } from '../../components/conference/SessionCard'
import { Badge } from '../../components/ui/Badge'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { conferencePath, entityPath } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import { attendeeDisplayName } from '../../data/selectors'
import type { AttendeeProfile } from '../../data/types'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useConferenceData, useDirectory, useOwnProfile, useSavedContacts } from '../../state/contexts'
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
        <SaveStarButton profile={profile} variant="full" />
        <PrivateNoteSection profile={profile} />
        <ListedSpeaker speakerId={profile.speakerId ?? null} />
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

/** Shown only when the attendee chose to show it and the speaker profile is published. */
function ListedSpeaker({ speakerId }: { speakerId: string | null }) {
  const conference = useConference()
  const index = useConferenceData()
  const speaker = speakerId ? index.speakersById.get(speakerId) : undefined
  if (!speaker) return null
  const sessions = index.sessionsBySpeaker.get(speaker.id) ?? []
  return (
    <section aria-labelledby="attendee-speaker" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="info" icon={<Mic aria-hidden="true" size={14} />}>
          Speaker
        </Badge>
        <h2 id="attendee-speaker" className="text-section-heading">
          Speaker at this conference
        </h2>
      </div>
      <div>
        <ButtonLink variant="secondary" to={entityPath.speaker(conference.slug, speaker.id)}>
          View speaker profile
        </ButtonLink>
      </div>
      {sessions.length > 0 && (
        <>
          <h3 className="text-card-heading">Presentations</h3>
          <ul className="flex flex-col gap-3">
            {sessions.map((s) => (
              <li key={s.id}>
                <SessionCard session={s} conferenceSlug={conference.slug} timeZone={conference.timeZone} headingLevel={4} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

/** The owner's private note about a saved person (Saved People). */
function PrivateNoteSection({ profile }: { profile: AttendeeProfile }) {
  const saved = useSavedContacts()
  const entry = saved.status === 'ready' ? saved.contacts.get(profile.id) : undefined
  const [editing, setEditing] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  if (!entry) return null
  // An editor opened for another account or conference is never reused.
  const isEditing = editing === saved.identity
  return (
    <section aria-labelledby="private-note-heading" className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <h2 id="private-note-heading" className="flex items-center gap-2 text-section-heading">
        <NotebookPen aria-hidden="true" size={20} />
        {noteCopy.label}
      </h2>
      {isEditing ? (
        <PrivateNoteEditor
          profileId={profile.id}
          name={attendeeDisplayName(profile)}
          contact={entry}
          onClose={(result) => {
            setEditing(null)
            setDone(result === 'saved' ? noteCopy.saved : result === 'deleted' ? noteCopy.deleted : null)
          }}
        />
      ) : (
        <>
          {entry.note ? (
            <p className="text-body whitespace-pre-wrap break-words">{entry.note}</p>
          ) : (
            <p className="text-meta">{noteCopy.help}</p>
          )}
          {done && (
            <p role="status" className="text-meta">
              {done}
            </p>
          )}
          <div>
            <Button
              variant="secondary"
              onClick={() => {
                setDone(null)
                setEditing(saved.identity)
              }}
            >
              {entry.note ? 'Edit note' : 'Add note'}
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
