import { Bookmark, CircleAlert, CircleHelp, LockKeyhole, RotateCw, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { AgendaToggle } from '../../components/conference/AgendaToggle'
import { CalendarExport } from '../../components/conference/CalendarExport'
import { ScheduleStatusBadge } from '../../components/conference/ScheduleStatusBadge'
import { SignInRequired } from '../../components/conference/SignInRequired'
import { Alert } from '../../components/ui/Alert'
import { Button, ButtonLink } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/Headers'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { accessCopy } from '../../auth/authCopy'
import { useConference } from '../../conference/context'
import { conferencePath, entityPath } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import { dayLabel } from '../../data/dayFormat'
import { sessionLocationLabel, sessionTypeLabel } from '../../data/selectors'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatTime, formatTimeRange, timeZoneName } from '../../lib/time'
import { useAgenda, useConferenceData, useContentStatus, useSignInPrompt } from '../../state/contexts'

const myAgendaCopy = {
  restrictedTitle: 'Your registration is not currently verified',
  restrictedText:
    "You can review and remove sessions you saved earlier, but you can't add new ones until your conference registration is verified.",
  unavailableHeading: 'No longer available',
  unavailableText: 'A session you saved is no longer part of the published schedule.',
  loadFailedTitle: "We couldn't load your agenda",
  loadFailedText: 'Check your connection and try again. Your saved sessions have not been changed.',
  staleTitle: "We couldn't refresh your agenda",
} as const

export function MyAgendaPage() {
  const conference = useConference()
  const index = useConferenceData()
  const agenda = useAgenda()
  const content = useContentStatus()
  const { requestSignIn } = useSignInPrompt()
  const copy = pageCopy.myAgenda
  useDocumentTitle(copy.title, conference.shortName)
  const tz = conference.timeZone
  const slug = conference.slug
  const live = agenda.storage === 'account'

  const header = (description?: string) => <PageHeader title={copy.title} description={description} />

  if (agenda.status === 'guest') {
    return (
      <div className="flex flex-col gap-6">
        {header()}
        <SignInRequired
          title="Sign in to create your personal agenda."
          description="Save sessions from the schedule, see overlaps and export your agenda to a calendar."
          promptTitle="Sign in to create your personal agenda."
        />
      </div>
    )
  }

  if (agenda.status === 'checking') {
    return (
      <div className="flex flex-col gap-6">
        {header()}
        <LoadingState label="Loading your agenda" />
      </div>
    )
  }

  if (agenda.status === 'error') {
    return (
      <div className="flex flex-col gap-6">
        {header()}
        <ErrorState title={myAgendaCopy.loadFailedTitle} description={myAgendaCopy.loadFailedText} onRetry={agenda.refresh} />
      </div>
    )
  }

  const total = agenda.sessions.length + agenda.unavailableIds.length
  const restricted = agenda.status === 'restricted'
  const registrationOptions = (
    <Button
      variant="secondary"
      icon={<CircleHelp aria-hidden="true" size={18} />}
      onClick={() => requestSignIn({ title: copy.title, description: accessCopy.unmatchedText })}
    >
      Registration options
    </Button>
  )

  if (total === 0) {
    return (
      <div className="flex flex-col gap-6">
        {header()}
        {restricted ? (
          <EmptyState
            icon={<LockKeyhole size={24} />}
            title={myAgendaCopy.restrictedTitle}
            description={accessCopy.unmatchedText}
            action={registrationOptions}
          />
        ) : (
          <EmptyState
            icon={<Bookmark size={24} />}
            title={copy.emptyTitle}
            description={copy.emptyDescription}
            action={<ButtonLink to={conferencePath(slug, 'schedule')}>{copy.emptyAction}</ButtonLink>}
          />
        )}
      </div>
    )
  }

  const conflictCount = agenda.conflicts.size
  const byDay = index.days
    .map((day) => ({ day, sessions: agenda.sessions.filter((s) => s.dayId === day.id) }))
    .filter((group) => group.sessions.length > 0)
  const countText = `${total} saved ${total === 1 ? 'session' : 'sessions'}.`

  return (
    <div className="flex flex-col gap-6">
      {header(live ? countText : `${countText} Stored in this browser for the demo account only.`)}

      {live && (
        <div className="flex flex-wrap items-center gap-2 text-meta">
          {agenda.lastUpdated && (
            <span>
              Updated {formatTime(agenda.lastUpdated, tz)} {timeZoneName(tz, agenda.lastUpdated)}
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            icon={<RotateCw aria-hidden="true" size={16} />}
            onClick={() => {
              agenda.refresh()
              content.refresh()
            }}
          >
            Refresh
          </Button>
        </div>
      )}

      {agenda.stale && (
        <Alert tone="warning" title={myAgendaCopy.staleTitle} live>
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Showing your agenda as last loaded
              {agenda.lastUpdated ? ` at ${formatTime(agenda.lastUpdated, tz)}` : ''}. Changes made on other devices may not appear.
            </span>
            <Button variant="secondary" size="sm" icon={<RotateCw aria-hidden="true" size={16} />} onClick={agenda.refresh}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {restricted && (
        <Alert tone="warning" title={myAgendaCopy.restrictedTitle}>
          <p>{myAgendaCopy.restrictedText}</p>
          <div className="mt-3">{registrationOptions}</div>
        </Alert>
      )}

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

      {agenda.unavailableIds.length > 0 && (
        <section aria-labelledby="agenda-unavailable" className="flex flex-col gap-3">
          <h2 id="agenda-unavailable" className="text-section-heading">
            {myAgendaCopy.unavailableHeading}
          </h2>
          <ul className="flex flex-col gap-3">
            {agenda.unavailableIds.map((id, i) => {
              const pending = agenda.isPending(id)
              const error = agenda.failure?.sessionId === id ? agenda.failure.message : null
              return (
                <li key={id} className="flex flex-col gap-2 rounded-card border border-border bg-disabled-bg p-4">
                  <p className="text-body">{myAgendaCopy.unavailableText}</p>
                  <div>
                    <Button variant="secondary" size="sm" disabled={pending} aria-busy={pending || undefined} onClick={() => agenda.remove(id)}>
                      {pending ? 'Removing…' : 'Remove from My Agenda'}
                      <span className="sr-only">: unavailable session {i + 1}</span>
                    </Button>
                  </div>
                  {error && (
                    <p className="flex items-start gap-1.5 text-label text-error">
                      <CircleAlert aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
                      <span>{error}</span>
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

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
