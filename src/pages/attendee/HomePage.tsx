import { ArrowRight, CalendarDays, Clock, Link2, MapPin } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge } from '../../components/ui/Badge'
import { ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PageHeader, SectionHeader } from '../../components/ui/Headers'
import { useConference } from '../../conference/context'
import { formatConferenceDates } from '../../conference/format'
import { conferencePath } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

function timeZoneLabel(timeZone: string): string {
  const part = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longGeneric' })
    .formatToParts(new Date())
    .find((p) => p.type === 'timeZoneName')
  return part?.value ?? timeZone
}

function DetailRow({ icon, term, children }: { icon: ReactNode; term: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0">
      <dt className="flex items-center gap-2 text-meta">
        <span aria-hidden="true" className="text-brand-secondary">
          {icon}
        </span>
        {term}
      </dt>
      <dd className="pl-7 text-body break-words">{children}</dd>
    </div>
  )
}

export function HomePage() {
  const conference = useConference()
  const copy = pageCopy.home
  useDocumentTitle(conference.name)

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <PageHeader
        title={conference.name}
        description={conference.location}
        eyebrow={
          conference.isPlaceholderContent ? (
            <span>
              <Badge tone="warning">Preview: temporary content</Badge>
            </span>
          ) : undefined
        }
      />

      <section
        aria-labelledby="welcome-heading"
        className="flex flex-col gap-4 rounded-card border border-transparent bg-brand-subtle p-5 md:p-6"
      >
        <h2 id="welcome-heading" className="text-section-heading text-brand">
          {copy.welcomeHeading}
        </h2>
        {conference.welcomeMessage && <p className="text-body">{conference.welcomeMessage}</p>}
        <div>
          <ButtonLink
            to={conferencePath(conference.slug, 'schedule')}
            icon={<ArrowRight aria-hidden="true" size={18} />}
            className="flex-row-reverse"
          >
            {copy.scheduleAction}
          </ButtonLink>
        </div>
      </section>

      <Card as="section" aria-labelledby="details-heading" className="flex flex-col gap-4">
        <SectionHeader id="details-heading" title={copy.detailsHeading} />
        <dl className="divide-y divide-border">
          <DetailRow icon={<CalendarDays size={18} />} term="Dates">
            {formatConferenceDates(conference)}
          </DetailRow>
          <DetailRow icon={<MapPin size={18} />} term="Location">
            {conference.location}
          </DetailRow>
          <DetailRow icon={<Clock size={18} />} term="Time zone">
            {timeZoneLabel(conference.timeZone)}
          </DetailRow>
          <DetailRow icon={<Link2 size={18} />} term="Registration">
            {conference.registrationUrl ? (
              <a
                href={conference.registrationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-brand underline underline-offset-4"
              >
                Register on the conference website
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : (
              copy.registrationPending
            )}
          </DetailRow>
        </dl>
      </Card>
    </div>
  )
}
