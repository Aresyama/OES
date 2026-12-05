import { Accessibility, CalendarDays, Clock, MapPin, Tag, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { AgendaToggle } from '../../components/conference/AgendaToggle'
import { personalFeaturesConnected } from '../../config/features'
import { CalendarExport } from '../../components/conference/CalendarExport'
import { ScheduleStatusBadge } from '../../components/conference/ScheduleStatusBadge'
import { Alert } from '../../components/ui/Alert'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { SectionHeader } from '../../components/ui/Headers'
import { useConference } from '../../conference/context'
import { conferencePath, entityPath } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import { isCanceled, overlappingSessions, sessionLocation, sessionTypeLabel } from '../../data/selectors'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatCalendarDate, formatTimeRange, timeZoneName } from '../../lib/time'
import { useAgenda, useConferenceData } from '../../state/contexts'
import { BackLink, EntityNotFound } from './shared'

function MetaRow({ icon, term, children }: { icon: ReactNode; term: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="mt-0.5 text-brand-secondary">
        {icon}
        <span className="sr-only">{term}</span>
      </dt>
      <dd className="text-body">{children}</dd>
    </div>
  )
}

export function SessionDetailPage() {
  const conference = useConference()
  const index = useConferenceData()
  const { sessionId } = useParams()
  const location = useLocation()
  const agenda = useAgenda()
  const session = sessionId ? index.sessionsById.get(sessionId) : undefined
  useDocumentTitle(session?.title ?? 'Session not found', conference.shortName)

  const from = (location.state as { from?: string } | null)?.from
  const backTo = from?.startsWith(conferencePath(conference.slug, 'schedule')) ? from : conferencePath(conference.slug, 'schedule')

  if (!session) {
    return (
      <EntityNotFound
        title="Session not found"
        description="This session does not exist, is not published or is no longer part of the schedule."
        backTo={conferencePath(conference.slug, 'schedule')}
        backLabel="Back to schedule"
      />
    )
  }

  const tz = conference.timeZone
  const day = index.daysById.get(session.dayId)
  const track = session.trackId ? index.tracksById.get(session.trackId) : null
  const { room, venue } = sessionLocation(index, session)
  const speakers = index.speakersBySession.get(session.id) ?? []
  const saved = agenda.isSaved(session.id)
  const overlapping = saved ? (agenda.conflicts.get(session.id) ?? []) : []
  const canceled = isCanceled(session)
  const wouldOverlap = saved || canceled ? [] : overlappingSessions(session, agenda.sessions)

  return (
    <article className="flex flex-col gap-6">
      <BackLink to={backTo} label="Back to schedule" />

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <ScheduleStatusBadge status={session.scheduleStatus} />
          <Badge tone="brand">{sessionTypeLabel(index, session.typeId)}</Badge>
          {track && <Badge tone="neutral">{track.name}</Badge>}
          {index.content.isSample && <Badge tone="warning">Sample session</Badge>}
        </div>
        <h1 className="text-page-title">{session.title}</h1>
      </header>

      {canceled && (
        <Alert tone="error" title="This session has been canceled">
          It remains listed so you know it will not take place.
        </Alert>
      )}
      {session.scheduleStatus === 'rescheduled' && (
        <Alert tone="warning" title="This session has been rescheduled">
          The date, time and location shown here are current.
        </Alert>
      )}

      {session.notice && (
        <Alert tone="info" title="Special instructions">
          <p className="whitespace-pre-line">{session.notice}</p>
        </Alert>
      )}

      <Card className="flex flex-col gap-4">
        <dl className="flex flex-col gap-3">
          {day && (
            <MetaRow icon={<CalendarDays size={20} aria-hidden="true" />} term="Date">
              {formatCalendarDate(day.date, 'long')}
            </MetaRow>
          )}
          <MetaRow icon={<Clock size={20} aria-hidden="true" />} term="Time">
            {formatTimeRange(session.startsAt, session.endsAt, tz)}{' '}
            <span className="text-meta">({timeZoneName(tz, new Date(session.startsAt))})</span>
          </MetaRow>
          {(room || venue) && (
            <MetaRow icon={<MapPin size={20} aria-hidden="true" />} term="Location">
              {room?.name}
              {venue && (
                <>
                  {room ? ', ' : ''}
                  <Link to={entityPath.venue(conference.slug, venue.id)} className="font-semibold text-brand underline underline-offset-4">
                    {venue.name}
                  </Link>
                </>
              )}
            </MetaRow>
          )}
          {room?.accessibilityNotes && (
            <MetaRow icon={<Accessibility size={20} aria-hidden="true" />} term="Accessibility">
              {room.accessibilityNotes}
            </MetaRow>
          )}
          {track && (
            <MetaRow icon={<Tag size={20} aria-hidden="true" />} term="Track">
              {track.name}
            </MetaRow>
          )}
        </dl>
        {personalFeaturesConnected && (
          <div className="flex flex-col gap-3 border-t border-border pt-4">
            {(!canceled || saved) && (
              <div>
                <AgendaToggle session={session} size="md" />
              </div>
            )}
            {wouldOverlap.length > 0 && (
              <p className="flex items-start gap-2 text-label text-warning">
                <TriangleAlert aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
                <span>
                  Overlaps with {wouldOverlap.map((w) => w.title).join(', ')} in your agenda. You can still add it.
                </span>
              </p>
            )}
            {overlapping.length > 0 && (
              <Alert tone="warning" title="Schedule overlap">
                <p>{pageCopy.myAgenda.conflictWarning}</p>
                <p className="mt-2 font-semibold">Overlaps with:</p>
                <ul className="list-disc pl-5">
                  {overlapping.map((o) => (
                    <li key={o.id}>
                      <Link to={entityPath.session(conference.slug, o.id)} className="underline underline-offset-2">
                        {o.title}
                      </Link>{' '}
                      ({formatTimeRange(o.startsAt, o.endsAt, tz)})
                    </li>
                  ))}
                </ul>
              </Alert>
            )}
          </div>
        )}
      </Card>

      {session.description && (
        <section aria-labelledby="session-about" className="flex flex-col gap-2">
          <SectionHeader id="session-about" title="About this session" />
          <p className="whitespace-pre-line text-body">{session.description}</p>
        </section>
      )}

      {speakers.length > 0 && (
        <section aria-labelledby="session-speakers" className="flex flex-col gap-3">
          <SectionHeader id="session-speakers" title={speakers.length > 1 ? 'Speakers' : 'Speaker'} />
          <ul className="flex flex-col gap-3">
            {speakers.map((sp) => (
              <li key={sp.id}>
                <Link
                  to={entityPath.speaker(conference.slug, sp.id)}
                  className="flex items-center gap-3 rounded-card border border-border bg-surface p-4 shadow-card hover:bg-hover"
                >
                  <Avatar name={sp.name} decorative />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-card-heading">{sp.name}</span>
                    {(sp.title || sp.organization) && (
                      <span className="text-meta">{[sp.title, sp.organization].filter(Boolean).join(', ')}</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="session-calendar" className="flex flex-col gap-3">
        <SectionHeader id="session-calendar" title="Add to your calendar" />
        {canceled ? (
          <p className="text-secondary">Calendar download is not available for canceled sessions.</p>
        ) : (
          <CalendarExport
            sessions={[session]}
            filename={`${session.id}.ics`}
            label="Download calendar file (.ics)"
            calendarName={conference.name}
          />
        )}
      </section>

    </article>
  )

}
