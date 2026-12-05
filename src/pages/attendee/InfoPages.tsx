import { prototypeEnabled } from '../../prototype/prototypeConfig'
import { sampleDataNotice } from '../../config/appMode'
import { appConfig } from '../../config/appConfig'
import { Accessibility, Building2, Car, Handshake, Info, MapPin, Megaphone, Navigation } from 'lucide-react'
import { ExternalLink } from '../../components/ui/ExternalLink'
import { directionsUrl, formatAddress, safeHttpUrl } from '../../lib/url'
import { Link, useParams } from 'react-router'
import { AnnouncementCard } from '../../components/conference/AnnouncementCard'
import { RefreshControl } from '../../components/conference/ContentFreshness'
import { ResourceCard, SponsorCard } from '../../components/conference/DirectoryCards'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { PageHeader, SectionHeader } from '../../components/ui/Headers'
import { EmptyState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { conferencePath, entityPath } from '../../conference/paths'
import { announcementPriorityLabel, publishedAnnouncements } from '../../data/selectors'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatDateTime } from '../../lib/time'
import { useClock, useConferenceData } from '../../state/contexts'
import { BackLink, EntityNotFound } from './shared'

function useMoreBack() {
  const conference = useConference()
  return <BackLink to={conferencePath(conference.slug, 'more')} label="Back to More" />
}

export function AnnouncementsPage() {
  const conference = useConference()
  const index = useConferenceData()
  const { now } = useClock()
  const back = useMoreBack()
  useDocumentTitle('Announcements', conference.shortName)
  const items = publishedAnnouncements(index.content.announcements, now)

  return (
    <div className="flex flex-col gap-6">
      {back}
      <PageHeader title="Announcements" description="Newest first." />
      <RefreshControl />
      {items.length === 0 ? (
        <EmptyState icon={<Megaphone size={24} />} title="No announcements yet" description="Conference updates will appear here." />
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((a) => (
            <li key={a.id}>
              <AnnouncementCard announcement={a} conferenceSlug={conference.slug} timeZone={conference.timeZone} headingLevel={2} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function AnnouncementDetailPage() {
  const conference = useConference()
  const index = useConferenceData()
  const { now } = useClock()
  const { announcementId } = useParams()
  const announcement = publishedAnnouncements(index.content.announcements, now).find((a) => a.id === announcementId)
  useDocumentTitle(announcement?.title ?? 'Announcement not found', conference.shortName)
  const back = conferencePath(conference.slug, 'announcements')

  if (!announcement) {
    return (
      <EntityNotFound
        title="Announcement not found"
        description="This announcement does not exist, has not been published or is no longer current."
        backTo={back}
        backLabel="Back to announcements"
      />
    )
  }
  const tone = announcement.priority === 'urgent' ? 'error' : announcement.priority === 'update' ? 'warning' : 'info'
  return (
    <article className="flex flex-col gap-4">
      <BackLink to={back} label="Back to announcements" />
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={tone}>{announcementPriorityLabel[announcement.priority]}</Badge>
        <time dateTime={announcement.publishedAt} className="text-meta">
          Published {formatDateTime(announcement.publishedAt, conference.timeZone)}
        </time>
      </div>
      <h1 className="text-page-title">{announcement.title}</h1>
      <p className="text-body">{announcement.body}</p>
      {index.content.isSample && <p className="text-meta">Sample announcement for this prototype.</p>}
    </article>
  )
}

export function VenuesPage() {
  const conference = useConference()
  const index = useConferenceData()
  const back = useMoreBack()
  useDocumentTitle('Venues and maps', conference.shortName)
  const venues = [...index.content.venues].sort((a, b) => a.order - b.order)
  const illustrative = venues.some((v) => v.isIllustrative)

  return (
    <div className="flex flex-col gap-6">
      {back}
      <PageHeader title="Venues and maps" />
      {illustrative && (
        <Alert tone="warning" title="Illustrative locations">
          These locations are illustrative. Confirmed venue information, addresses and maps will be provided later.
        </Alert>
      )}
      {venues.length === 0 ? (
        <EmptyState icon={<Building2 size={24} />} title="Venues not yet announced" description="Venue information will appear here once confirmed." />
      ) : (
        <ul className="flex flex-col gap-3">
          {venues.map((v) => {
            const rooms = index.content.rooms.filter((r) => r.venueId === v.id).sort((a, b) => a.order - b.order)
            return (
              <li key={v.id}>
                <Card className="flex flex-col gap-2">
                  <h2 className="text-card-heading">
                    <Link to={entityPath.venue(conference.slug, v.id)} className="hover:text-brand hover:underline">
                      {v.name}
                    </Link>
                  </h2>
                  {v.description && <p className="text-secondary">{v.description}</p>}
                  {formatAddress(v) && <p className="text-meta">{formatAddress(v)}</p>}
                  {rooms.length > 0 && <p className="text-meta">Rooms: {rooms.map((r) => r.name).join(', ')}</p>}
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function VenueDetailPage() {
  const conference = useConference()
  const index = useConferenceData()
  const { venueId } = useParams()
  const venue = venueId ? index.venuesById.get(venueId) : undefined
  useDocumentTitle(venue?.name ?? 'Venue not found', conference.shortName)
  const back = conferencePath(conference.slug, 'venues')
  if (!venue) {
    return <EntityNotFound title="Venue not found" description="This venue does not exist." backTo={back} backLabel="Back to venues" />
  }
  const rooms = index.content.rooms.filter((r) => r.venueId === venue.id).sort((a, b) => a.order - b.order)
  const address = formatAddress(venue)
  const mapUrl = safeHttpUrl(venue.mapUrl)
  const directions = directionsUrl(venue)
  const hasLocationDetails = Boolean(address || mapUrl || directions || venue.accessibilityNotes || venue.parkingNotes)

  return (
    <div className="flex flex-col gap-6">
      <BackLink to={back} label="Back to venues" />
      <PageHeader title={venue.name} description={venue.description ?? undefined} />
      {venue.isIllustrative && (
        <Alert tone="warning" title="Illustrative location">
          This location is illustrative. Confirmed venue information, including address, directions, parking and
          accessibility details, will be provided later.
        </Alert>
      )}
      {hasLocationDetails && (
        <Card as="section" aria-labelledby="venue-location" className="flex flex-col gap-3">
          <h2 id="venue-location" className="text-section-heading">
            Location details
          </h2>
          <dl className="flex flex-col gap-3">
            {address && (
              <div className="flex gap-3">
                <dt className="mt-0.5 text-brand-secondary">
                  <MapPin aria-hidden="true" size={20} />
                  <span className="sr-only">Address</span>
                </dt>
                <dd className="text-body">{address}</dd>
              </div>
            )}
            {venue.accessibilityNotes && (
              <div className="flex gap-3">
                <dt className="mt-0.5 text-brand-secondary">
                  <Accessibility aria-hidden="true" size={20} />
                  <span className="sr-only">Accessibility</span>
                </dt>
                <dd className="whitespace-pre-line text-body">{venue.accessibilityNotes}</dd>
              </div>
            )}
            {venue.parkingNotes && (
              <div className="flex gap-3">
                <dt className="mt-0.5 text-brand-secondary">
                  <Car aria-hidden="true" size={20} />
                  <span className="sr-only">Parking</span>
                </dt>
                <dd className="whitespace-pre-line text-body">{venue.parkingNotes}</dd>
              </div>
            )}
          </dl>
          {(mapUrl || directions) && (
            <div className="flex flex-wrap gap-x-6">
              <ExternalLink href={mapUrl}>View map</ExternalLink>
              <ExternalLink href={directions}>
                <Navigation aria-hidden="true" size={16} /> Get directions
              </ExternalLink>
            </div>
          )}
        </Card>
      )}
      {rooms.length > 0 && (
        <section aria-labelledby="venue-rooms" className="flex flex-col gap-3">
          <SectionHeader id="venue-rooms" title="Rooms and areas" />
          <Card padding="none">
            <ul className="divide-y divide-border">
              {rooms.map((r) => {
                const count = index.content.sessions.filter((s) => s.roomId === r.id).length
                return (
                  <li key={r.id} className="flex min-h-14 flex-col justify-center gap-1 px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-body">{r.name}</span>
                      <span className="text-meta">
                        {count} {count === 1 ? 'session' : 'sessions'}
                      </span>
                    </div>
                    {r.description && <p className="text-secondary">{r.description}</p>}
                    {r.accessibilityNotes && (
                      <p className="flex items-start gap-1.5 text-meta">
                        <Accessibility aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
                        <span>
                          <span className="sr-only">Accessibility: </span>
                          {r.accessibilityNotes}
                        </span>
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          </Card>
        </section>
      )}
    </div>
  )
}

export function InfoPage() {
  const conference = useConference()
  const index = useConferenceData()
  const back = useMoreBack()
  useDocumentTitle('Conference information', conference.shortName)
  const items = [...index.content.information].sort((a, b) => a.order - b.order)
  return (
    <div className="flex flex-col gap-6">
      {back}
      <PageHeader title="Conference information" />
      {items.length === 0 ? (
        <EmptyState icon={<Info size={24} />} title="Information coming soon" description="Conference information will appear here." />
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.id}>
              <Card as="section" aria-labelledby={`info-${item.id}`} className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id={`info-${item.id}`} className="text-card-heading">
                    {item.title}
                  </h2>
                  {item.isPending && <Badge tone="neutral">To be confirmed</Badge>}
                </div>
                <p className="text-body">{item.body}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function SponsorsPage() {
  const conference = useConference()
  const index = useConferenceData()
  const back = useMoreBack()
  useDocumentTitle('Sponsors and partners', conference.shortName)
  const sponsors = [...index.content.sponsors].sort((a, b) => a.order - b.order)
  return (
    <div className="flex flex-col gap-6">
      {back}
      <PageHeader title="Sponsors and partners" />
      {sponsors.some((s) => s.isPlaceholder) && (
        <Alert tone="warning" title="Example placeholders">
          These are fictional placeholder organizations that demonstrate the layout. They do not represent actual sponsors or partners.
        </Alert>
      )}
      {sponsors.length === 0 ? (
        <EmptyState icon={<Handshake size={24} />} title="Sponsors coming soon" description="Sponsors and partners will be recognized here." />
      ) : (
        <ul className="flex flex-col gap-3">
          {sponsors.map((s) => (
            <SponsorCard key={s.id} sponsor={s} headingLevel={2} />
          ))}
        </ul>
      )}
    </div>
  )
}

export function ResourcesPage() {
  const conference = useConference()
  const index = useConferenceData()
  const back = useMoreBack()
  useDocumentTitle('Resources', conference.shortName)
  const resources = [...index.content.resources].sort((a, b) => a.order - b.order)
  return (
    <div className="flex flex-col gap-6">
      {back}
      <PageHeader title="Resources" description="Downloads and links will be added here as they become available." />
      {resources.length === 0 ? (
        <EmptyState icon={<Info size={24} />} title="Resources coming soon" description="Conference resources will appear here." />
      ) : (
        <ul className="flex flex-col gap-3">
          {resources.map((r) => (
            <ResourceCard key={r.id} resource={r} headingLevel={2} />
          ))}
        </ul>
      )}
    </div>
  )
}

export function HelpPage() {
  const conference = useConference()
  const back = useMoreBack()
  useDocumentTitle('Help', conference.shortName)
  return (
    <div className="flex flex-col gap-6">
      {back}
      <PageHeader title="Help" />
      {prototypeEnabled ? (
        <>
          <Card as="section" aria-labelledby="help-prototype" className="flex flex-col gap-2">
            <h2 id="help-prototype" className="text-section-heading">
              About this prototype
            </h2>
            <p className="text-body">
              This is a preview of the conference app. The schedule, dates, venues, speakers, attendees, sponsors and
              announcements are fictional sample content and do not represent confirmed conference information.
            </p>
          </Card>
          <Card as="section" aria-labelledby="help-signin" className="flex flex-col gap-2">
            <h2 id="help-signin" className="text-section-heading">
              Demo sign-in
            </h2>
            <p className="text-body">
              Sign-in is simulated. The demo account uses a fictional attendee and never asks for an email, password or
              personal information. Your agenda and profile changes are saved only in this browser, are not secure
              storage and can be cleared with Reset demo data on My Profile.
            </p>
          </Card>
        </>
      ) : (
        <>
          {sampleDataNotice && (
            <Card as="section" aria-labelledby="help-sample" className="flex flex-col gap-2">
              <h2 id="help-sample" className="text-section-heading">
                About this development site
              </h2>
              <p className="text-body">
                This site is used to develop and test {appConfig.productName}. The schedule, dates, venues, speakers,
                sponsors and announcements are fictional sample content and do not represent confirmed conference
                information.
              </p>
            </Card>
          )}
          <Card as="section" aria-labelledby="help-signin" className="flex flex-col gap-2">
            <h2 id="help-signin" className="text-section-heading">
              Signing in
            </h2>
            <p className="text-body">
              Sign in with the email address you used to register for this conference. {appConfig.productName} emails you
              a six-digit verification code; there is no password and no Google account is needed. If the code doesn't
              arrive, check your spam or junk folder, confirm your email address and try again.
            </p>
          </Card>
        </>
      )}
      <Card as="section" aria-labelledby="help-states" className="flex flex-col gap-2">
        <h2 id="help-states" className="text-section-heading">
          Missing information or an error?
        </h2>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-body">
          <li>
            <strong>Coming soon, To be confirmed or to be announced</strong> means the information has not been
            published yet. Nothing is wrong with the app.
          </li>
          <li>
            <strong>Something went wrong</strong> or <strong>could not be loaded</strong> is an application error. Use
            Try again, or reload the page.
          </li>
          <li>
            <strong>Not found</strong> means the link points to an item that does not exist.
          </li>
        </ul>
      </Card>
    </div>
  )
}
