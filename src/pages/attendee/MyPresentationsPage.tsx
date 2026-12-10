import { Mic } from 'lucide-react'
import { SessionCard } from '../../components/conference/SessionCard'
import { SignInRequired } from '../../components/conference/SignInRequired'
import { ButtonLink } from '../../components/ui/Button'
import { PageHeader, SectionHeader } from '../../components/ui/Headers'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { conferencePath, entityPath } from '../../conference/paths'
import { dayLabel } from '../../data/dayFormat'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { myPresentationsCopy } from '../../speaker/copy'
import { useSpeakerLink } from '../../speaker/speakerLinkContext'
import { useConferenceData, useOwnProfile } from '../../state/contexts'
import { BackLink } from './shared'


/**
 * Published sessions of the speaker record linked to this account, from the
 * same public content as the schedule (refreshed with it). Read-only: the
 * organizers' schedule editor stays authoritative, and nothing is added to
 * the personal agenda automatically.
 */
export function MyPresentationsPage() {
  const conference = useConference()
  const index = useConferenceData()
  const own = useOwnProfile()
  const link = useSpeakerLink()
  const copy = myPresentationsCopy
  useDocumentTitle(copy.title, conference.shortName)
  const speaker = link.speakerId ? index.speakersById.get(link.speakerId) : undefined
  const sessions = speaker ? (index.sessionsBySpeaker.get(speaker.id) ?? []) : []

  let body
  if (own.status === 'guest') {
    body = <SignInRequired title="Sign in to see your presentations" description="Speakers whose account is linked to their speaker profile see their published presentations here." promptTitle="Sign in to see your presentations" />
  } else if (link.status === 'checking' || own.status === 'checking') {
    body = <LoadingState label="Checking your speaker profile" />
  } else if (link.status === 'error') {
    body = <ErrorState title="We couldn't check your speaker profile" description="Check your connection and try again." onRetry={link.refresh} />
  } else if (link.status === 'none') {
    body = <EmptyState icon={<Mic size={24} />} title={copy.notSpeakerTitle} description={copy.notSpeakerText} />
  } else if (!speaker) {
    body = <EmptyState icon={<Mic size={24} />} title={copy.unpublishedTitle} description={copy.unpublishedText} />
  } else {
    const byDay = index.days
      .map((day) => ({ day, items: sessions.filter((s) => s.dayId === day.id) }))
      .filter((group) => group.items.length > 0)
    body = (
      <div className="flex flex-col gap-6">
        <div>
          <ButtonLink variant="secondary" to={entityPath.speaker(conference.slug, speaker.id)}>
            View my speaker profile
          </ButtonLink>
        </div>
        {sessions.length === 0 ? (
          <EmptyState icon={<Mic size={24} />} title={copy.noSessionsTitle} description={copy.noSessionsText} />
        ) : (
          byDay.map(({ day, items }) => (
            <section key={day.id} aria-labelledby={`presentations-${day.id}`} className="flex flex-col gap-3">
              <SectionHeader id={`presentations-${day.id}`} title={dayLabel(day, index.days)} />
              <ul className="flex flex-col gap-3">
                {items.map((s) => (
                  <li key={s.id}>
                    <SessionCard session={s} conferenceSlug={conference.slug} timeZone={conference.timeZone} headingLevel={3} />
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
        <p className="text-meta">
          Times, rooms and status come from the published schedule and update automatically. Contact the organizers to request changes.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink to={conferencePath(conference.slug, 'profile')} label="Back to My profile" />
      <PageHeader title={copy.title} description="Your published sessions at this conference." />
      {body}
    </div>
  )
}
