import { Mic } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { SessionCard } from '../../components/conference/SessionCard'
import { Avatar } from '../../components/ui/Avatar'
import { ExternalLink } from '../../components/ui/ExternalLink'
import { Card } from '../../components/ui/Card'
import { PageHeader, SectionHeader } from '../../components/ui/Headers'
import { SearchInput } from '../../components/ui/SearchInput'
import { EmptyState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { conferencePath, entityPath } from '../../conference/paths'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useConferenceData } from '../../state/contexts'
import { BackLink, EntityNotFound } from './shared'

export function SpeakersPage() {
  const conference = useConference()
  const index = useConferenceData()
  const [query, setQuery] = useState('')
  useDocumentTitle('Speakers', conference.shortName)

  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const speakers = [...index.content.speakers]
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((s) => {
      const hay = [s.name, s.title ?? '', s.organization ?? ''].join(' ').toLowerCase()
      return terms.every((t) => hay.includes(t))
    })

  return (
    <div className="flex flex-col gap-6">
      <BackLink to={conferencePath(conference.slug, 'more')} label="Back to More" />
      <PageHeader
        title="Speakers"
        description={index.content.isSample ? 'Fictional sample speakers.' : undefined}
      />
      {index.content.speakers.length === 0 ? (
        <EmptyState icon={<Mic size={24} />} title="Speakers not yet announced" description="Speaker profiles will appear here once confirmed." />
      ) : (
        <>
          <SearchInput label="Search speakers" hideLabel={false} placeholder="Name, title or organization" value={query} onChange={(e) => setQuery(e.target.value)} />
          <p role="status" className="text-meta">
            {speakers.length} {speakers.length === 1 ? 'speaker' : 'speakers'}
          </p>
          {speakers.length === 0 ? (
            <EmptyState icon={<Mic size={24} />} title="No speakers found" description="Try a different search." />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {speakers.map((sp) => (
                <li key={sp.id}>
                  <Link
                    to={entityPath.speaker(conference.slug, sp.id)}
                    className="flex h-full items-center gap-3 rounded-card border border-border bg-surface p-4 shadow-card hover:bg-hover"
                  >
                    <Avatar name={sp.name} src={sp.photoUrl} decorative />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-card-heading">{sp.name}</span>
                      {sp.title && <span className="text-meta">{sp.title}</span>}
                      {sp.organization && <span className="text-meta">{sp.organization}</span>}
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

export function SpeakerDetailPage() {
  const conference = useConference()
  const index = useConferenceData()
  const { speakerId } = useParams()
  const speaker = speakerId ? index.speakersById.get(speakerId) : undefined
  useDocumentTitle(speaker?.name ?? 'Speaker not found', conference.shortName)
  const back = conferencePath(conference.slug, 'speakers')

  if (!speaker) {
    return <EntityNotFound title="Speaker not found" description="This speaker profile does not exist." backTo={back} backLabel="Back to speakers" />
  }
  const sessions = index.sessionsBySpeaker.get(speaker.id) ?? []

  return (
    <div className="flex flex-col gap-6">
      <BackLink to={back} label="Back to speakers" />
      <Card className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={speaker.name} src={speaker.photoUrl} size="lg" decorative />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="text-page-title">{speaker.name}</h1>
            {speaker.title && <p className="text-body">{speaker.title}</p>}
            {speaker.organization && <p className="text-secondary">{speaker.organization}</p>}
          </div>
        </div>
        {speaker.bio && <p className="whitespace-pre-line text-body">{speaker.bio}</p>}
        {(speaker.websiteUrl || speaker.linkedinUrl) && (
          <div className="flex flex-wrap gap-x-6">
            <ExternalLink href={speaker.websiteUrl}>Website</ExternalLink>
            <ExternalLink href={speaker.linkedinUrl}>LinkedIn</ExternalLink>
          </div>
        )}
        {index.content.isSample && <p className="text-meta">Fictional sample speaker.</p>}
      </Card>
      {sessions.length > 0 && (
        <section aria-labelledby="speaker-sessions" className="flex flex-col gap-3">
          <SectionHeader id="speaker-sessions" title="Sessions" />
          <ul className="flex flex-col gap-3">
            {sessions.map((s) => (
              <li key={s.id}>
                <SessionCard session={s} conferenceSlug={conference.slug} timeZone={conference.timeZone} headingLevel={3} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
