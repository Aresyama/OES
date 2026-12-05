import { BookmarkCheck, MapPin, TriangleAlert, UserRound } from 'lucide-react'
import { Link } from 'react-router'
import { entityPath } from '../../conference/paths'
import { isCanceled, sessionLocationLabel, sessionTypeLabel } from '../../data/selectors'
import type { Session } from '../../data/types'
import { formatTimeRange } from '../../lib/time'
import { useAgenda, useConferenceData } from '../../state/contexts'
import { Badge } from '../ui/Badge'
import { agendaConnected } from '../../config/features'
import { cn } from '../../lib/cn'
import { AgendaToggle } from './AgendaToggle'
import { ScheduleStatusBadge } from './ScheduleStatusBadge'

interface SessionCardProps {
  session: Session
  conferenceSlug: string
  timeZone: string
  headingLevel?: 3 | 4
  /** Router state passed to the details link (e.g. to return to filtered schedule). */
  linkState?: unknown
  showAgendaToggle?: boolean
}

/**
 * Session summary. The title link and the agenda button are separate,
 * sibling controls (no nested interactive elements).
 */
export function SessionCard({
  session,
  conferenceSlug,
  timeZone,
  headingLevel = 4,
  linkState,
  showAgendaToggle = true,
}: SessionCardProps) {
  const index = useConferenceData()
  const { isSaved, isPending, conflicts } = useAgenda()
  const Heading = headingLevel === 3 ? 'h3' : 'h4'
  const track = session.trackId ? index.tracksById.get(session.trackId) : null
  const location = sessionLocationLabel(index, session)
  const speakers = index.speakersBySession.get(session.id) ?? []
  const saved = isSaved(session.id)
  const confirmed = saved && !isPending(session.id)
  const overlapping = saved ? (conflicts.get(session.id) ?? []) : []
  const canceled = isCanceled(session)
  // Canceled sessions cannot be newly saved; a saved one can still be removed.
  const toggleVisible = agendaConnected && showAgendaToggle && (!canceled || saved)

  return (
    <article
      className={cn(
        'flex flex-col gap-3 rounded-card border p-4',
        canceled ? 'border-border bg-disabled-bg' : 'border-border bg-surface shadow-card',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <ScheduleStatusBadge status={session.scheduleStatus} />
        <p className="text-meta">{formatTimeRange(session.startsAt, session.endsAt, timeZone)}</p>
        <Badge tone="brand">{sessionTypeLabel(index, session.typeId)}</Badge>
        {track && <Badge tone="neutral">{track.name}</Badge>}
      </div>
      <Heading className="text-card-heading">
        <Link
          to={entityPath.session(conferenceSlug, session.id)}
          state={linkState}
          className="text-text underline-offset-4 hover:text-brand hover:underline"
        >
          {session.title}
        </Link>
      </Heading>
      {(location || speakers.length > 0) && (
        <dl className="flex flex-col gap-1 text-secondary">
          {location && (
            <div className="flex items-start gap-2">
              <dt>
                <MapPin aria-hidden="true" size={16} className="mt-1" />
                <span className="sr-only">Location</span>
              </dt>
              <dd>{location}</dd>
            </div>
          )}
          {speakers.length > 0 && (
            <div className="flex items-start gap-2">
              <dt>
                <UserRound aria-hidden="true" size={16} className="mt-1" />
                <span className="sr-only">{speakers.length > 1 ? 'Speakers' : 'Speaker'}</span>
              </dt>
              <dd>{speakers.map((s) => s.name).join(', ')}</dd>
            </div>
          )}
        </dl>
      )}
      {(saved || toggleVisible) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <div className="flex flex-col gap-1">
            {confirmed && (
              <span className="flex items-center gap-1.5 text-label text-success">
                <BookmarkCheck aria-hidden="true" size={16} /> In My Agenda
              </span>
            )}
            {overlapping.length > 0 && (
              <span className="flex items-center gap-1.5 text-label text-warning">
                <TriangleAlert aria-hidden="true" size={16} />
                Overlaps with {overlapping.length} saved {overlapping.length === 1 ? 'session' : 'sessions'}
              </span>
            )}
          </div>
          {toggleVisible && <AgendaToggle session={session} />}
        </div>
      )}
    </article>
  )
}
