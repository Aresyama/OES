import { useParams } from 'react-router'
import { AttendeeProfileView } from '../../components/conference/AttendeeProfileView'
import { SignInRequired } from '../../components/conference/SignInRequired'
import { Card } from '../../components/ui/Card'
import { LoadingState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { conferencePath } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import { attendeeDisplayName } from '../../data/selectors'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useDirectory } from '../../state/useDirectory'
import { BackLink, EntityNotFound } from './shared'

export function AttendeeDetailPage() {
  const conference = useConference()
  const { attendeeId } = useParams()
  const directory = useDirectory()
  // Only profiles returned by the directory query (opted in) can be viewed.
  const profile = directory.profiles.find((p) => p.id === attendeeId)
  useDocumentTitle(profile ? attendeeDisplayName(profile) : 'Attendee', conference.shortName)
  const back = conferencePath(conference.slug, 'attendees')

  if (directory.status === 'guest') {
    return (
      <div className="flex flex-col gap-6">
        <BackLink to={back} label="Back to attendees" />
        <SignInRequired
          title={pageCopy.attendees.guestTitle}
          description={pageCopy.attendees.guestDescription}
          promptTitle="Sign in to view the attendee directory."
        />
      </div>
    )
  }
  if (directory.status === 'loading') return <LoadingState label="Loading profile" />
  if (!profile) {
    return (
      <EntityNotFound
        title="Attendee not found"
        description="This profile does not exist or is not shared in the attendee directory."
        backTo={back}
        backLabel="Back to attendees"
      />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink to={back} label="Back to attendees" />
      <Card>
        <AttendeeProfileView profile={profile} />
      </Card>
      <p className="text-meta">Fictional sample profile. Contact details are shown only when an attendee chooses to share them.</p>
    </div>
  )
}
