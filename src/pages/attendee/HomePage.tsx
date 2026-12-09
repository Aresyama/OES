import { ArrowRight, Bookmark, CalendarDays, Clock, Info, MapPin, Megaphone, Mic, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { AnnouncementCard } from '../../components/conference/AnnouncementCard'
import { ListLinkRow } from '../../components/conference/ListLinkRow'
import { SessionCard } from '../../components/conference/SessionCard'
import { Alert } from '../../components/ui/Alert'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PageHeader, SectionHeader } from '../../components/ui/Headers'
import { useConference } from '../../conference/context'
import { formatConferenceDates } from '../../conference/format'
import { conferencePath, entityPath } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import {
  activeUrgentAnnouncements,
  conferenceTimeState,
  featuredSpeakers,
  groupByStartTime,
  isCanceled,
  publishedAnnouncements,
  sessionsHappeningNow,
  upcomingSessions,
} from '../../data/selectors'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { timeZoneName } from '../../lib/time'
import { agendaConnected } from '../../config/features'
import { useLiveAuth } from '../../auth/LiveAuthContext'
import { LoadingState } from '../../components/ui/States'
import { useAgenda, useClock, useConferenceData, useSignInPrompt } from '../../state/contexts'
import { dayLabel, sampleDateRange } from '../../data/dayFormat'
import { Link } from 'react-router'

/** Urgent announcements shown in full on Home before linking to the rest. */
const URGENT_ON_HOME = 2

const HAPPENING_NOW_LIMIT = 3

function Section({ id, title, action, children }: { id: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <SectionHeader id={id} title={title} action={action} />
      {children}
    </section>
  )
}

function HelpfulInformation({ slug }: { slug: string }) {
  return (
    <Section id="home-info" title="Helpful information">
      <Card padding="none">
        <ul className="divide-y divide-border">
          <li>
            <ListLinkRow to={conferencePath(slug, 'info')} label="Conference information" icon={Info} />
          </li>
          <li>
            <ListLinkRow to={conferencePath(slug, 'venues')} label="Venues and maps" icon={MapPin} />
          </li>
          <li>
            <ListLinkRow to={conferencePath(slug, 'announcements')} label="Announcements" icon={Megaphone} />
          </li>
        </ul>
      </Card>
    </Section>
  )
}

export function HomePage() {
  const conference = useConference()
  const index = useConferenceData()
  const { now } = useClock()
  const live = useLiveAuth() !== null
  const agenda = useAgenda()
  const { requestSignIn } = useSignInPrompt()
  useDocumentTitle(conference.name)

  const slug = conference.slug
  const tz = conference.timeZone
  const { content } = index
  const { phase, currentDay } = conferenceTimeState(index.days, tz, now)
  const urgent = activeUrgentAnnouncements(content.announcements, now)
  const published = publishedAnnouncements(content.announcements, now)
  const welcome = content.welcomeMessage ?? conference.welcomeMessage
  const sampleDates = content.isSample ? sampleDateRange(index.days) : null

  const header = (
    <PageHeader
      title={conference.name}
      description={
        <span className="flex flex-col gap-1">
          <span className="flex items-center gap-1.5">
            <MapPin aria-hidden="true" size={16} /> {conference.location}
          </span>
          <span className="flex items-center gap-1.5">
            <CalendarDays aria-hidden="true" size={16} />
            {sampleDates ?? formatConferenceDates(conference)}
          </span>
        </span>
      }
      eyebrow={
        sampleDates ? (
          <span>
            <Badge tone="warning">Illustrative sample dates</Badge>
          </span>
        ) : undefined
      }
    />
  )

  // The newest urgent notices in full; any others stay one link away.
  const urgentBlock = urgent.length > 0 && (
    <section aria-labelledby="home-urgent" className="flex flex-col gap-3">
      <h2 id="home-urgent" className="sr-only">
        Urgent announcements
      </h2>
      {urgent.slice(0, URGENT_ON_HOME).map((a) => (
        <AnnouncementCard key={a.id} announcement={a} conferenceSlug={slug} timeZone={tz} />
      ))}
      {urgent.length > URGENT_ON_HOME && (
        <Link
          to={conferencePath(slug, 'announcements')}
          className="inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-brand underline underline-offset-4"
        >
          View all {urgent.length} urgent announcements
          <ArrowRight aria-hidden="true" size={16} />
        </Link>
      )}
      <p className="text-meta">{pageCopy.home.urgentNote}</p>
    </section>
  )

  if (phase === 'during') {
    const daySessions = currentDay ? index.content.sessions.filter((s) => s.dayId === currentDay.id) : []
    const now_ = sessionsHappeningNow(daySessions, now)
    const nextGroups = groupByStartTime(upcomingSessions(daySessions, now)).slice(0, 2)
    const nextAgenda = agenda.sessions.find((s) => !isCanceled(s) && Date.parse(s.endsAt) > now.getTime())

    return (
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          {header}
          {currentDay && (
            <p className="text-section-heading text-brand">
              Today: {dayLabel(currentDay, index.days, 'medium')}
              {currentDay.title && <span className="text-text-secondary"> · {currentDay.title}</span>}
            </p>
          )}
        </div>
        {urgentBlock}

        {agendaConnected && agenda.status !== 'restricted' && (
          <Section id="home-next" title="Next on your agenda">
            {agenda.status === 'guest' ? (
              <Card className="flex flex-col gap-3">
                <p className="text-body">Sign in to see the next session on your personal agenda.</p>
                <div>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      requestSignIn({
                        title: 'Sign in to create your personal agenda.',
                        description: live
                          ? 'Sign in with the email address you used to register.'
                          : 'In this prototype you can continue with a simulated demo sign-in.',
                      })
                    }
                  >
                    {live ? 'Sign in' : 'Demo sign-in'}
                  </Button>
                </div>
              </Card>
            ) : agenda.status === 'checking' ? (
              <LoadingState label="Loading your agenda" />
            ) : agenda.status === 'error' ? (
              <Card className="flex flex-col gap-3">
                <p className="text-body">We couldn't load your agenda.</p>
                <div>
                  <Button variant="secondary" onClick={agenda.refresh}>
                    Try again
                  </Button>
                </div>
              </Card>
            ) : nextAgenda ? (
              <SessionCard session={nextAgenda} conferenceSlug={slug} timeZone={tz} headingLevel={3} />
            ) : (
              <Card className="flex flex-col gap-3">
                <p className="text-body">No upcoming sessions in your agenda.</p>
                <div>
                  <ButtonLink variant="secondary" to={conferencePath(slug, 'schedule')}>
                    {pageCopy.home.scheduleAction}
                  </ButtonLink>
                </div>
              </Card>
            )}
          </Section>
        )}

        <Section
          id="home-now"
          title="What's happening now"
          action={
            now_.length > HAPPENING_NOW_LIMIT ? (
              <Link to={conferencePath(slug, 'schedule')} className="font-semibold text-brand underline underline-offset-4">
                View full schedule
              </Link>
            ) : undefined
          }
        >
          {now_.length === 0 ? (
            <p className="text-secondary">No sessions are in progress right now.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {now_.slice(0, HAPPENING_NOW_LIMIT).map((s) => (
                <li key={s.id}>
                  <SessionCard session={s} conferenceSlug={slug} timeZone={tz} headingLevel={3} />
                </li>
              ))}
            </ul>
          )}
          {now_.length > HAPPENING_NOW_LIMIT && (
            <p className="text-meta">
              Showing {HAPPENING_NOW_LIMIT} of {now_.length} sessions in progress.
            </p>
          )}
        </Section>

        <Section id="home-upcoming" title="Coming up next">
          {nextGroups.length === 0 ? (
            <p className="text-secondary">No more sessions today.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {nextGroups.flatMap((g) => g.sessions).slice(0, 4).map((s) => (
                <li key={s.id}>
                  <SessionCard session={s} conferenceSlug={slug} timeZone={tz} headingLevel={3} />
                </li>
              ))}
            </ul>
          )}
          <div>
            <ButtonLink variant="secondary" to={conferencePath(slug, 'schedule')}>
              View full schedule
            </ButtonLink>
          </div>
        </Section>

        <HelpfulInformation slug={slug} />
      </div>
    )
  }

  if (phase === 'after') {
    return (
      <div className="flex flex-col gap-8">
        {header}
        <section aria-labelledby="home-thanks" className="flex flex-col gap-3 rounded-card bg-brand-subtle p-5 md:p-6">
          <h2 id="home-thanks" className="text-section-heading text-brand">
            Thank you for joining us
          </h2>
          <p className="text-body">
            Thank you for being part of {conference.shortName}. Conference resources and follow-up materials will be
            shared here.
          </p>
        </section>
        <Section id="home-evaluation" title="Conference evaluation">
          <Alert tone="info" title="Evaluation coming soon">
            The conference evaluation will be available here once it is published. We look forward to your feedback.
          </Alert>
        </Section>
        <Section id="home-after-links" title="Look back">
          <Card padding="none">
            <ul className="divide-y divide-border">
              <li>
                <ListLinkRow to={conferencePath(slug, 'resources')} label="Conference resources" icon={Sparkles} />
              </li>
              <li>
                <ListLinkRow to={conferencePath(slug, 'schedule')} label="Conference schedule" icon={CalendarDays} />
              </li>
              {agendaConnected && (
                <li>
                  <ListLinkRow to={conferencePath(slug, 'myAgenda')} label="My Agenda" icon={Bookmark} />
                </li>
              )}
            </ul>
          </Card>
        </Section>
      </div>
    )
  }

  // Before the conference, or no published schedule yet.
  const keynoteSpeakers = featuredSpeakers(index)

  return (
    <div className="flex flex-col gap-8">
      {header}
      {urgentBlock}

      <section aria-labelledby="home-welcome" className="flex flex-col gap-4 rounded-card bg-brand-subtle p-5 md:p-6">
        <h2 id="home-welcome" className="text-section-heading text-brand">
          {pageCopy.home.welcomeHeading}
        </h2>
        {welcome && <p className="text-body">{welcome}</p>}
        <div className="flex flex-wrap gap-3">
          <ButtonLink
            to={conferencePath(slug, 'schedule')}
            icon={<ArrowRight aria-hidden="true" size={18} />}
            className="flex-row-reverse"
          >
            {pageCopy.home.scheduleAction}
          </ButtonLink>
        </div>
      </section>

      {agendaConnected && content.sessions.length > 0 && (
        <Card as="section" aria-labelledby="home-agenda-invite" className="flex flex-col gap-3">
          <h2 id="home-agenda-invite" className="flex items-center gap-2 text-section-heading">
            <Bookmark aria-hidden="true" size={20} className="text-brand-secondary" /> Build your personal agenda
          </h2>
          <p className="text-body">
            Save the sessions you want to attend, see overlaps at a glance and export them to your calendar.
          </p>
          <div>
            <ButtonLink variant="secondary" to={conferencePath(slug, agenda.status === 'ready' ? 'myAgenda' : 'schedule')}>
              {agenda.status === 'ready' ? 'Open My Agenda' : 'Start with the schedule'}
            </ButtonLink>
          </div>
        </Card>
      )}

      {published.length > 0 && (
        <Section
          id="home-announcements"
          title="Announcements"
          action={
            <Link to={conferencePath(slug, 'announcements')} className="font-semibold text-brand underline underline-offset-4">
              View all
            </Link>
          }
        >
          <ul className="flex flex-col gap-3">
            {published.slice(0, 2).map((a) => (
              <li key={a.id}>
                <AnnouncementCard announcement={a} conferenceSlug={slug} timeZone={tz} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {keynoteSpeakers.length > 0 && (
        <Section
          id="home-speakers"
          title="Featured speakers"
          action={
            <Link to={conferencePath(slug, 'speakers')} className="font-semibold text-brand underline underline-offset-4">
              All speakers
            </Link>
          }
        >
          <ul className="grid gap-3 sm:grid-cols-2">
            {keynoteSpeakers.map((sp) => (
              <li key={sp.id}>
                <Link
                  to={entityPath.speaker(slug, sp.id)}
                  className="flex h-full items-center gap-3 rounded-card border border-border bg-surface p-4 shadow-card hover:bg-hover"
                >
                  <Avatar name={sp.name} src={sp.photoUrl} decorative />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-card-heading">{sp.name}</span>
                    {sp.title && <span className="text-meta">{sp.title}</span>}
                  </span>
                  <Mic aria-hidden="true" size={18} className="ml-auto shrink-0 text-text-secondary" />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Card as="section" aria-labelledby="home-details" className="flex flex-col gap-3">
        <SectionHeader id="home-details" title={pageCopy.home.detailsHeading} />
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-meta">Location</dt>
            <dd className="text-body">{conference.location}</dd>
          </div>
          <div>
            <dt className="text-meta">Time zone</dt>
            <dd className="flex items-center gap-1.5 text-body">
              <Clock aria-hidden="true" size={16} /> {timeZoneName(tz, now)}
            </dd>
          </div>
          <div>
            <dt className="text-meta">Official dates</dt>
            <dd className="text-body">{formatConferenceDates(conference)}</dd>
          </div>
          <div>
            <dt className="text-meta">Registration</dt>
            <dd className="text-body">
              {conference.registrationUrl ? (
                <a href={conference.registrationUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline underline-offset-4">
                  Register on the conference website<span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : (
                !conference.registrationLinks?.length && pageCopy.home.registrationPending
              )}
              {conference.registrationLinks && conference.registrationLinks.length > 0 && (
                <ul className="mt-1 flex flex-col gap-1">
                  {conference.registrationLinks.map((link) => (
                    <li key={link.url}>
                      <a href={link.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline underline-offset-4">
                        {link.label}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </div>
        </dl>
      </Card>

      <HelpfulInformation slug={slug} />
    </div>
  )
}
