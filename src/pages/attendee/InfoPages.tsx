import { prototypeEnabled } from '../../prototype/prototypeConfig'
import { sampleDataNotice } from '../../config/appMode'
import { appConfig } from '../../config/appConfig'
import { Accessibility, Building2, Car, Handshake, Info, MapPin, Megaphone, Navigation } from 'lucide-react'
import { ExternalLink } from '../../components/ui/ExternalLink'
import { directionsUrl, formatAddress, safeHttpUrl } from '../../lib/url'
import type { ReactNode } from 'react'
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
import type { OrganizerContact } from '../../conference/types'
import type { ConferenceInformationItem } from '../../data/types'
import { conferencePath, entityPath } from '../../conference/paths'
import { announcementPriorityLabel, publishedAnnouncements } from '../../data/selectors'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatDateTime } from '../../lib/time'
import { useClock, useConferenceData } from '../../state/contexts'
import { BackLink, EntityNotFound } from './shared'

/** The category organizers give the information item that is the conference's privacy notice. */
const PRIVACY_CATEGORY = 'privacy'
const isPrivacyItem = (item: ConferenceInformationItem) => item.category?.trim().toLowerCase() === PRIVACY_CATEGORY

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
      <p className="whitespace-pre-line text-body">{announcement.body}</p>
      {announcement.expiresAt && (
        <p className="text-meta">
          Current until <time dateTime={announcement.expiresAt}>{formatDateTime(announcement.expiresAt, conference.timeZone)}</time>
        </p>
      )}
      <RefreshControl />
      {index.content.isSample && <p className="text-meta">Fictional sample announcement.</p>}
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
  const items = index.content.information.filter((i) => !isPrivacyItem(i)).sort((a, b) => a.order - b.order)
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
  const evaluationUrl = safeHttpUrl(conference.evaluationUrl)
  return (
    <div className="flex flex-col gap-6">
      {back}
      <PageHeader
        title="Resources"
        description="Conference documents, links and the conference evaluation appear here. Items marked Coming soon are not available yet."
      />
      <RefreshControl />
      {evaluationUrl && (
        <Card as="section" aria-labelledby="resources-evaluation" className="flex flex-col gap-2">
          <h2 id="resources-evaluation" className="text-card-heading">
            Conference evaluation
          </h2>
          <p className="text-secondary">Share feedback about your conference experience.</p>
          <ExternalLink href={evaluationUrl} className="self-start">
            Open the conference evaluation
          </ExternalLink>
        </Card>
      )}
      {resources.length === 0 && !evaluationUrl ? (
        <EmptyState icon={<Info size={24} />} title="Resources coming soon" description="Conference resources will appear here." />
      ) : resources.length === 0 ? null : (
        <ul className="flex flex-col gap-3">
          {resources.map((r) => (
            <ResourceCard key={r.id} resource={r} headingLevel={2} />
          ))}
        </ul>
      )}
    </div>
  )
}

function HelpSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Card as="section" aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-section-heading">
        {title}
      </h2>
      {children}
    </Card>
  )
}

function OrganizerContactSection({ contact }: { contact: OrganizerContact | null }) {
  const email = contact?.email?.trim() || null
  const website = safeHttpUrl(contact?.websiteUrl)
  if (!contact || (!email && !website && !contact.phone)) return null
  return (
    <HelpSection id="help-contact" title="Contact the conference organizers">
      {contact.name && <p className="text-body">{contact.name}</p>}
      <ul className="flex flex-col gap-1 text-body">
        {email && (
          <li>
            Email:{' '}
            <a href={`mailto:${email}`} className="font-semibold text-brand underline underline-offset-4">
              {email}
            </a>
          </li>
        )}
        {contact.phone && <li>Phone: {contact.phone}</li>}
        {website && (
          <li>
            <ExternalLink href={website}>Organizer website</ExternalLink>
          </li>
        )}
      </ul>
    </HelpSection>
  )
}

export function HelpPage() {
  const conference = useConference()
  const back = useMoreBack()
  useDocumentTitle('Help', conference.shortName)
  const contact = conference.organizerContact
  const contactHint = contact?.email || contact?.phone || contact?.websiteUrl ? ' Contact the conference organizers below.' : ''
  return (
    <div className="flex flex-col gap-6">
      {back}
      <PageHeader title="Help" />
      {prototypeEnabled ? (
        <>
          <HelpSection id="help-prototype" title="About this prototype">
            <p className="text-body">
              This is a preview of the conference app. The schedule, dates, venues, speakers, attendees, sponsors and
              announcements are fictional sample content and do not represent confirmed conference information.
            </p>
          </HelpSection>
          <HelpSection id="help-signin" title="Demo sign-in">
            <p className="text-body">
              Sign-in is simulated. The demo account uses a fictional attendee and never asks for an email, password or
              personal information. Your agenda and profile changes are saved only in this browser, are not secure
              storage and can be cleared with Reset demo data on My Profile.
            </p>
          </HelpSection>
        </>
      ) : (
        <>
          {sampleDataNotice && (
            <HelpSection id="help-sample" title="About this development site">
              <p className="text-body">
                This site is used to develop and test {appConfig.productName}. The schedule, dates, venues, speakers,
                sponsors and announcements are fictional sample content and do not represent confirmed conference
                information.
              </p>
            </HelpSection>
          )}
          <HelpSection id="help-signin" title="Signing in">
            <ul className="flex list-disc flex-col gap-2 pl-5 text-body">
              <li>
                Browsing the schedule, speakers and conference information does not require an account. Sign in to save
                sessions and to use attendee profiles and the attendee directory.
              </li>
              <li>Sign in with the email address you used to register for this conference. There is no password.</li>
              <li>
                {appConfig.productName} emails you a six-digit verification code. Enter it on the sign-in screen. If it
                doesn't arrive within a few minutes, check your spam or junk folder, confirm the address and request a
                new code. Use the most recent code you received.
              </li>
            </ul>
          </HelpSection>
          <HelpSection id="help-matching" title="If we can't match your registration">
            <p className="text-body">
              After you sign in, {appConfig.productName} checks your email address against the conference registration
              list. If no registration matches, you can still browse the conference, but My Agenda, profiles and the
              directory are not available. Sign out and sign in again with the email address you registered with. If you
              registered recently, your registration may not have been added yet.{contactHint}
            </p>
          </HelpSection>
        </>
      )}
      <HelpSection id="help-agenda" title="My Agenda">
        <ul className="flex list-disc flex-col gap-2 pl-5 text-body">
          <li>
            Use <strong>Add to My Agenda</strong> on a session to save it, and <strong>Remove from My Agenda</strong> to
            remove it. Your saved sessions appear in My Agenda. A profile is not required.
          </li>
          <li>
            You can save sessions that overlap. Overlapping sessions are marked so you can decide later which one to
            attend.
          </li>
          <li>
            <strong>Calendar export</strong> downloads your saved sessions (or a single session) as a calendar file.
            Downloaded calendar events do not update automatically when the conference schedule changes. Check this
            app for the latest times and rooms, and export again after changes.
          </li>
        </ul>
      </HelpSection>
      <HelpSection id="help-profile" title="Profiles and the attendee directory">
        <ul className="flex list-disc flex-col gap-2 pl-5 text-body">
          <li>A conference profile is optional. Your agenda works without one.</li>
          <li>
            Your profile is private until you choose <strong>Include my profile in the attendee directory</strong>. Only
            verified attendees of this conference can see the directory. You can remove your profile from the directory,
            or delete it, at any time.
          </li>
          <li>
            Your contact email is separate from your sign-in email and is shared only after you turn on{' '}
            <strong>Share my contact email with other verified attendees</strong>. If you change or remove your contact
            email, sharing turns off until you turn it on again.
          </li>
        </ul>
      </HelpSection>
      <HelpSection id="help-saved-people" title="Saved People and private notes">
        <ul className="flex list-disc flex-col gap-2 pl-5 text-body">
          <li>
            In Attendees, select the <strong>star</strong> on someone's card or profile to add them to{' '}
            <strong>Saved People</strong>. Select it again to remove them. You don't need a directory listing of your own
            to save other attendees.
          </li>
          <li>
            You can add a short private note (up to 1,000 characters) to remember a conversation or a follow-up. Only you
            can view your saved people and notes in the app. Saving someone does not notify them. Avoid sensitive
            personal information, passwords or confidential information.
          </li>
          <li>
            If someone leaves the attendee directory, they are removed from your Saved People together with your note.
            Saved People needs an internet connection and is never stored on your device. You can clear your saved
            people and notes at any time from Your conference data.
          </li>
        </ul>
      </HelpSection>
      <HelpSection id="help-refresh" title="Keeping information up to date">
        <ul className="flex list-disc flex-col gap-2 pl-5 text-body">
          <li>
            While the app is open it checks for updates about every minute, when you return to it and when your
            connection comes back. Use <strong>Refresh</strong> to check right away.
          </li>
          <li>
            If an update fails, the schedule and conference information stay visible with the time of the last
            update. The attendee directory is hidden until it can be refreshed.
          </li>
          <li>Urgent notices appear on Home. This app is not an emergency alert service.</li>
        </ul>
      </HelpSection>
      <HelpSection id="help-states" title="Missing information or an error?">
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
      </HelpSection>
      <OrganizerContactSection contact={contact} />
      <p className="text-meta text-text-secondary">
        <Link to={conferencePath(conference.slug, 'privacy')} className="underline underline-offset-4">
          Privacy
        </Link>
      </p>
    </div>
  )
}

/** The conference's privacy notice: the published information item whose category is "Privacy". */
export function PrivacyPage() {
  const conference = useConference()
  const index = useConferenceData()
  useDocumentTitle('Privacy', conference.shortName)
  const notice = [...index.content.information].sort((a, b) => a.order - b.order).find(isPrivacyItem)
  return (
    <div className="flex flex-col gap-6">
      <BackLink to={conferencePath(conference.slug, 'help')} label="Back to Help" />
      <PageHeader title={notice?.title ?? 'Privacy'} />
      {notice ? (
        <Card as="section" aria-label="Privacy notice" className="flex flex-col gap-3">
          {notice.isPending && <Badge tone="neutral">To be confirmed</Badge>}
          {notice.body
            .split(/\n\s*\n/)
            .map((paragraph) => paragraph.trim())
            .filter(Boolean)
            .map((paragraph, i) => (
              <p key={i} className="text-body whitespace-pre-line">
                {paragraph}
              </p>
            ))}
        </Card>
      ) : (
        <EmptyState icon={<Info size={24} />} title="Privacy notice coming soon" description="The organizers will publish the privacy notice here." />
      )}
    </div>
  )
}
