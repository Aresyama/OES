import { Bookmark, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { AgendaToggle } from '../../components/conference/AgendaToggle'
import { CalendarExport } from '../../components/conference/CalendarExport'
import { ScheduleStatusBadge } from '../../components/conference/ScheduleStatusBadge'
import { SignInRequired } from '../../components/conference/SignInRequired'
import { Alert } from '../../components/ui/Alert'
import { ButtonLink } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/Headers'
import { EmptyState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { conferencePath, entityPath } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import { sessionLocationLabel, sessionTypeLabel } from '../../data/selectors'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatTimeRange } from '../../lib/time'
import { useAgenda, useConferenceData, useDemoAuth } from '../../state/contexts'
import { dayLabel } from '../../data/dayFormat'

export function MyAgendaPage() {
  const conference = useConference()
  const index = useConferenceData()
  const { user } = useDemoAuth()
  const agenda = useAgenda()
  const copy = pageCopy.myAgenda
  useDocumentTitle(copy.title, conference.shortName)
  const tz = conference.timeZone
  const slug = conference.slug

  if (!user) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={copy.title} />
        <SignInRequired
          title="Sign in to create your personal agenda."
          description="Save sessions from the schedule, see overlaps and export your agenda to a calendar."
          promptTitle="Sign in to create your personal agenda."
        />
      </div>
    )
  }

  if (agenda.sessions.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={copy.title} />
        <EmptyState
          icon={<Bookmark size={24} />}
          title={copy.emptyTitle}
          description={copy.emptyDescription}
          action={<ButtonLink to={conferencePath(slug, 'schedule')}>{copy.emptyAction}</ButtonLink>}
        />
      </div>
    )
  }

  const conflictCount = agenda.conflicts.size
  const byDay = index.days
    .map((day) => ({ day, sessions: agenda.sessions.filter((s) => s.dayId === day.id) }))
    .filter((group) => group.sessions.length > 0)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={copy.title}
        description={`${agenda.sessions.length} saved ${agenda.sessions.length === 1 ? 'session' : 'sessions'}. Stored in this browser for the demo account only.`}
      />

      {conflictCount > 0 && (
        <Alert tone="warning" title={`${conflictCount} saved sessions overlap`}>
          Overlapping sessions are marked below. You can keep them and decide which to attend later.
        </Alert>
      )}

      {byDay.map(({ day, sessions }) => (
        <section key={day.id} aria-labelledby={`agenda-${day.id}`} className="flex flex-col gap-3">
          <h2 id={`agenda-${day.id}`} className="text-section-heading">
            {dayLabel(day, index.days, 'medium')}
          </h2>
          <ol className="flex flex-col gap-3">
            {sessions.map((session) => {
              const overlaps = agenda.conflicts.get(session.id) ?? []
              const location = sessionLocationLabel(index, session)
              return (
                <li key={session.id} className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4 shadow-card">
                  <p className="flex flex-wrap items-center gap-2 text-meta">
                    <ScheduleStatusBadge status={session.scheduleStatus} />
                    {formatTimeRange(session.startsAt, session.endsAt, tz)} · {sessionTypeLabel(index, session.typeId)}
                  </p>
                  <h3 className="text-card-heading">
                    <Link to={entityPath.session(slug, session.id)} className="hover:text-brand hover:underline">
                      {session.title}
                    </Link>
                  </h3>
                  {location && <p className="text-secondary">{location}</p>}
                  {overlaps.length > 0 && (
                    <p className="flex items-start gap-2 text-label text-warning">
                      <TriangleAlert aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
                      <span>
                        <span className="font-semibold">Overlap:</span> conflicts with{' '}
                        {overlaps.map((o, i) => (
                          <span key={o.id}>
                            {i > 0 && ', '}
                            <Link to={entityPath.session(slug, o.id)} className="underline underline-offset-2">
                              {o.title}
                            </Link>
                          </span>
                        ))}
                      </span>
                    </p>
                  )}
                  <div className="pt-1">
                    <AgendaToggle session={session} />
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      ))}

      <section aria-labelledby="agenda-export" className="flex flex-col gap-3 border-t border-border pt-6">
        <h2 id="agenda-export" className="text-section-heading">
          Export
        </h2>
        <CalendarExport
          sessions={agenda.sessions}
          filename={`${slug}-my-agenda.ics`}
          label="Download my agenda (.ics)"
          calendarName={`${conference.shortName}: My Agenda`}
        />
      </section>
    </div>
  )
}
