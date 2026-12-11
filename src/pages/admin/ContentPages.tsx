import { useMemo } from 'react'
import type {
  AnnouncementRow,
  DayRow,
  InformationRow,
  ResourceRow,
  RoomRow,
  SessionTypeRow,
  SpeakerRow,
  SponsorRow,
  TrackRow,
  VenueRow,
} from '../../admin/api'
import { PageIntro } from '../../admin/components/common'
import { EntityManager, type EntityConfig } from '../../admin/components/EntityManager'
import type { FieldDef } from '../../admin/forms'
import { useAdminConference, useAdminLoad, useAdminSession } from '../../admin/context'
import { speakerName } from '../../admin/schedule'
import { SpeakerAccountLink } from '../../admin/components/SpeakerAccountLink'
import { localInstant, toLocalParts } from '../../admin/zonedTime'
import { Badge } from '../../components/ui/Badge'
import { Tabs } from '../../components/ui/Tabs'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

const orderField: FieldDef = { name: 'display_order', label: 'Display order', kind: 'integer', hint: 'Lower numbers are listed first.', min: 0, maxValue: 100000 }
const byOrder = <T extends { display_order: number }>(a: T, b: T) => a.display_order - b.display_order

function useTitle(title: string) {
  const { conference } = useAdminConference()
  useDocumentTitle(title, `${conference.short_name} administration`)
}

/* ---------------------------------------------------------------- Program */

const dayConfig: EntityConfig<DayRow> = {
  table: 'conference_days',
  singular: 'Day',
  plural: 'Days',
  order: 'day_number',
  publishable: true,
  fields: [
    { name: 'day_number', label: 'Day number', kind: 'integer', required: true, min: 1, maxValue: 60 },
    { name: 'date', label: 'Date', kind: 'date', required: true },
    { name: 'title', label: 'Title', kind: 'text', max: 200, hint: 'Optional, such as "Field trips".' },
    { name: 'description', label: 'Description', kind: 'textarea', max: 2000 },
  ],
  label: (row) => `Day ${row.day_number}${row.title ? `: ${row.title}` : ''}`,
  meta: (row) => row.date,
  publishNote: 'Sessions on this day also need to be published to appear.',
}

const typeConfig: EntityConfig<SessionTypeRow> = {
  table: 'session_types',
  singular: 'Session type',
  plural: 'Session types',
  order: 'display_order',
  publishable: true,
  sort: byOrder,
  fields: [
    { name: 'name', label: 'Name', kind: 'text', required: true, max: 100, placeholder: 'Keynote' },
    { name: 'description', label: 'Description', kind: 'textarea', max: 1000 },
    orderField,
  ],
  defaults: { display_order: '0' },
  label: (row) => row.name,
}

const trackConfig: EntityConfig<TrackRow> = {
  table: 'tracks',
  singular: 'Track',
  plural: 'Tracks',
  order: 'display_order',
  publishable: true,
  sort: byOrder,
  fields: [
    { name: 'name', label: 'Name', kind: 'text', required: true, max: 100 },
    { name: 'description', label: 'Description', kind: 'textarea', max: 1000 },
    { name: 'color', label: 'Color', kind: 'color', hint: 'Optional. Always shown together with the track name, never on its own.' },
    orderField,
  ],
  defaults: { display_order: '0' },
  label: (row) => row.name,
}

export function ProgramSetupPage() {
  useTitle('Days, types and tracks')
  return (
    <>
      <PageIntro
        title="Days, types and tracks"
        description="Set up the building blocks of the schedule. Published sessions can only use published days, types and tracks."
      />
      <Tabs
        label="Program setup"
        items={[
          { id: 'days', label: 'Days', content: <EntityManager config={dayConfig} /> },
          { id: 'types', label: 'Session types', content: <EntityManager config={typeConfig} /> },
          { id: 'tracks', label: 'Tracks', content: <EntityManager config={trackConfig} /> },
        ]}
      />
    </>
  )
}

/* -------------------------------------------------------------- Speakers */

const speakerFields: readonly FieldDef[] = [
  { name: 'first_name', label: 'First name', kind: 'text', required: true, max: 100 },
  { name: 'last_name', label: 'Last name', kind: 'text', max: 100 },
  { name: 'professional_title', label: 'Professional title', kind: 'text', max: 200 },
  { name: 'organization', label: 'Organization', kind: 'text', max: 200 },
  { name: 'biography', label: 'Biography', kind: 'textarea', max: 5000, hint: 'Plain text. Line breaks are kept.' },
  { name: 'photo_asset_id', label: 'Photo', kind: 'asset', assetKind: 'speaker_photo', hint: 'Use a photo the speaker has approved for publication.' },
  { name: 'website_url', label: 'Website', kind: 'url', max: 2048 },
  { name: 'linkedin_url', label: 'LinkedIn', kind: 'url', max: 2048 },
  { name: 'featured', label: 'Featured speaker', kind: 'checkbox' },
]


const speakerConfig: EntityConfig<SpeakerRow> = {
  table: 'speakers',
  singular: 'Speaker',
  plural: 'Speakers',
  order: 'last_name',
  publishable: true,
  fields: speakerFields,
  label: speakerName,
  searchText: (row) => [row.organization, row.professional_title].filter(Boolean).join(' '),
  meta: (row) => (
    <>
      {[row.professional_title, row.organization].filter(Boolean).join(', ')}
      {row.featured && <Badge tone="info">Featured</Badge>}
    </>
  ),
  transform: (values) => ({ ...values, last_name: values.last_name ?? '' }),
  publishNote: 'Published speakers appear on published sessions and the speaker list.',
  editorExtra: (row) => <SpeakerAccountLink speakerId={row.id} speakerName={speakerName(row)} />,
}

export function SpeakersAdminPage() {
  useTitle('Speakers')
  return (
    <>
      <PageIntro title="Speakers" description="Speakers appear in the attendee app once published." />
      <EntityManager config={speakerConfig} />
    </>
  )
}

/* ------------------------------------------------------------- Locations */

const venueConfig: EntityConfig<VenueRow> = {
  table: 'venues',
  singular: 'Venue',
  plural: 'Venues',
  order: 'display_order',
  publishable: true,
  sort: byOrder,
  fields: [
    { name: 'name', label: 'Name', kind: 'text', required: true, max: 200 },
    { name: 'description', label: 'Description', kind: 'textarea', max: 2000 },
    { name: 'address', label: 'Street address', kind: 'text', max: 300 },
    { name: 'city', label: 'City', kind: 'text', max: 120 },
    { name: 'region', label: 'State or region', kind: 'text', max: 120 },
    { name: 'postal_code', label: 'Postal code', kind: 'text', max: 20 },
    { name: 'country', label: 'Country', kind: 'text', max: 120 },
    { name: 'latitude', label: 'Latitude', kind: 'decimal', min: -90, maxValue: 90 },
    { name: 'longitude', label: 'Longitude', kind: 'decimal', min: -180, maxValue: 180 },
    { name: 'map_url', label: 'Map link', kind: 'url', max: 2048 },
    { name: 'accessibility_notes', label: 'Accessibility notes', kind: 'textarea', max: 2000 },
    { name: 'parking_notes', label: 'Parking notes', kind: 'textarea', max: 2000 },
    orderField,
  ],
  defaults: { display_order: '0' },
  validate: (values): Record<string, string> =>
    (values.latitude === '') !== (values.longitude === '') ? { longitude: 'Enter both latitude and longitude, or neither.' } : {},
  label: (row) => row.name,
  meta: (row) => [row.address, row.city].filter(Boolean).join(', '),
}

function RoomsManager() {
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const venues = useAdminLoad(() => api.listRows<VenueRow>('venues', conference.id, 'display_order'), [api, conference.id])
  const config = useMemo<EntityConfig<RoomRow>>(() => {
    const list = venues.data ?? []
    const venueName = (id: string) => list.find((v) => v.id === id)?.name ?? 'Unknown venue'
    return {
      table: 'rooms',
      singular: 'Room',
      plural: 'Rooms',
      order: 'display_order',
      publishable: true,
      sort: (a, b) => venueName(a.venue_id).localeCompare(venueName(b.venue_id)) || a.display_order - b.display_order,
      fields: [
        { name: 'venue_id', label: 'Venue', kind: 'select', required: true, options: list.map((v) => ({ value: v.id, label: v.name })) },
        { name: 'name', label: 'Name', kind: 'text', required: true, max: 200 },
        { name: 'description', label: 'Description', kind: 'textarea', max: 2000 },
        { name: 'capacity', label: 'Capacity', kind: 'integer', min: 1, maxValue: 100000 },
        { name: 'accessibility_notes', label: 'Accessibility notes', kind: 'textarea', max: 2000 },
        orderField,
      ],
      defaults: { display_order: '0' },
      label: (row) => row.name,
      meta: (row) => venueName(row.venue_id),
      publishNote: 'A room is shown only when its venue is also published.',
      emptyText: 'Add a venue first, then add its rooms.',
    }
  }, [venues.data])
  if (venues.status !== 'ready') return null
  return <EntityManager key={venues.data.length} config={config} />
}

export function LocationsPage() {
  useTitle('Venues and rooms')
  return (
    <>
      <PageIntro title="Venues and rooms" description="Sessions are assigned to rooms. A venue cannot be deleted while it has rooms." />
      <Tabs
        label="Locations"
        items={[
          { id: 'venues', label: 'Venues', content: <EntityManager config={venueConfig} /> },
          { id: 'rooms', label: 'Rooms', content: <RoomsManager /> },
        ]}
      />
    </>
  )
}

/* --------------------------------------------------------- Announcements */

const priorityOptions = [
  { value: 'information', label: 'Information' },
  { value: 'update', label: 'Update' },
  { value: 'urgent', label: 'Urgent' },
]

function announcementState(row: AnnouncementRow, now = Date.now()): string {
  if (row.status !== 'published') return 'Draft'
  if (row.expires_at && Date.parse(row.expires_at) <= now) return 'Expired'
  if (row.published_at && Date.parse(row.published_at) > now) return 'Scheduled'
  return 'Visible to attendees'
}

export function AnnouncementsAdminPage() {
  useTitle('Announcements')
  const { conference } = useAdminConference()
  const tz = conference.time_zone
  const config = useMemo<EntityConfig<AnnouncementRow>>(
    () => ({
      table: 'announcements',
      singular: 'Announcement',
      plural: 'Announcements',
      order: 'created_at',
      publishable: true,
      sort: (a, b) => b.created_at.localeCompare(a.created_at),
      fields: [
        { name: 'title', label: 'Title', kind: 'text', required: true, max: 200 },
        { name: 'message', label: 'Message', kind: 'textarea', required: true, max: 5000, hint: 'Plain text. Links are not clickable.' },
        { name: 'priority', label: 'Priority', kind: 'select', required: true, options: priorityOptions, hint: 'Urgent announcements are highlighted and need an expiration time.' },
        { name: 'publish_date', label: 'Publish on (date)', kind: 'date', hint: `Optional, ${tz}. Leave empty to publish immediately when you publish.` },
        { name: 'publish_time', label: 'Publish at (time)', kind: 'time', visible: (v) => Boolean(v.publish_date) },
        { name: 'expires_date', label: 'Expires on (date)', kind: 'date', hint: `Optional, ${tz}. Expired announcements are hidden from attendees.` },
        { name: 'expires_time', label: 'Expires at (time)', kind: 'time', visible: (v) => Boolean(v.expires_date) },
      ],
      defaults: { priority: 'information' },
      validate: (v) => {
        const errors: Record<string, string> = {}
        if (v.publish_date && !v.publish_time) errors.publish_time = 'Enter a time.'
        if (v.expires_date && !v.expires_time) errors.expires_time = 'Enter a time.'
        if (v.priority === 'urgent' && !v.expires_date) errors.expires_date = 'Urgent announcements need an expiration date and time.'
        return errors
      },
      toForm: (row) => {
        const published = row.published_at ? toLocalParts(row.published_at, tz) : null
        const expires = row.expires_at ? toLocalParts(row.expires_at, tz) : null
        return {
          ...row,
          publish_date: published?.date ?? '',
          publish_time: published?.time ?? '',
          expires_date: expires?.date ?? '',
          expires_time: expires?.time ?? '',
        }
      },
      transform: (values) => {
        const { publish_date, publish_time, expires_date, expires_time, ...rest } = values
        let published_at: string | null = null
        let expires_at: string | null = null
        if (publish_date) {
          const result = localInstant(String(publish_date), String(publish_time), tz)
          if ('error' in result) return result.error
          published_at = result.iso
        }
        if (expires_date) {
          const result = localInstant(String(expires_date), String(expires_time), tz)
          if ('error' in result) return result.error
          expires_at = result.iso
        }
        if (published_at && expires_at && expires_at <= published_at) return 'The expiration must be after the publication time.'
        return { ...rest, published_at, expires_at }
      },
      label: (row) => row.title,
      meta: (row) => (
        <>
          <Badge tone={row.priority === 'urgent' ? 'error' : row.priority === 'update' ? 'warning' : 'info'}>
            {priorityOptions.find((p) => p.value === row.priority)?.label}
          </Badge>
          <span>{announcementState(row)}</span>
        </>
      ),
      publishNote:
        'If it has a future publication time it stays hidden until then. Urgent announcements are highlighted on the home screen for every attendee until they expire.',
    }),
    [tz],
  )
  return (
    <>
      <PageIntro
        title="Announcements"
        description={`Announcements are shown in the attendee app when published, after their publication time and before they expire. Times use ${tz}.`}
      />
      <EntityManager config={config} />
    </>
  )
}

/* ------------------------------------------------------------- Resources */

const resourceKinds = [
  { value: 'document', label: 'Document (PDF)' },
  { value: 'external_link', label: 'Web link' },
  { value: 'evaluation', label: 'Evaluation' },
  { value: 'other', label: 'Other' },
]

const resourceConfig: EntityConfig<ResourceRow> = {
  table: 'resources',
  singular: 'Resource',
  plural: 'Resources',
  order: 'display_order',
  publishable: true,
  sort: byOrder,
  fields: [
    { name: 'title', label: 'Title', kind: 'text', required: true, max: 200 },
    { name: 'description', label: 'Description', kind: 'textarea', max: 2000 },
    { name: 'kind', label: 'Kind', kind: 'select', required: true, options: resourceKinds },
    { name: 'asset_id', label: 'PDF document', kind: 'asset', assetKind: 'document', visible: (v) => v.kind === 'document' },
    { name: 'url', label: 'Web address', kind: 'url', max: 2048, visible: (v) => v.kind !== 'document' },
    {
      name: 'availability_status',
      label: 'Availability',
      kind: 'select',
      required: true,
      options: [
        { value: 'coming_soon', label: 'Coming soon' },
        { value: 'available', label: 'Available' },
      ],
      hint: 'An available resource needs a document or web address.',
    },
    orderField,
  ],
  defaults: { kind: 'document', availability_status: 'coming_soon', display_order: '0' },
  validate: (v): Record<string, string> => {
    if (v.availability_status !== 'available') return {}
    if (v.kind === 'document' && !v.asset_id) return { asset_id: 'Upload a PDF, or set availability to Coming soon.' }
    if (v.kind !== 'document' && !String(v.url).trim()) return { url: 'Enter a web address, or set availability to Coming soon.' }
    return {}
  },
  transform: (values) => (values.kind === 'document' ? { ...values, url: null } : { ...values, asset_id: null }),
  label: (row) => row.title,
  meta: (row) => (
    <>
      <span>{resourceKinds.find((k) => k.value === row.kind)?.label}</span>
      <span>{row.availability_status === 'available' ? 'Available' : 'Coming soon'}</span>
    </>
  ),
}

export function ResourcesAdminPage() {
  useTitle('Resources')
  return (
    <>
      <PageIntro title="Resources" description="Documents and links for attendees. Uploaded PDFs are stored privately and opened through short-lived links." />
      <EntityManager config={resourceConfig} />
    </>
  )
}

/* -------------------------------------------------------------- Sponsors */

const sponsorConfig: EntityConfig<SponsorRow> = {
  table: 'sponsors',
  singular: 'Sponsor',
  plural: 'Sponsors',
  order: 'display_order',
  publishable: true,
  sort: byOrder,
  fields: (rows) => [
    { name: 'name', label: 'Name', kind: 'text', required: true, max: 200 },
    {
      name: 'tier',
      label: 'Tier',
      kind: 'text',
      max: 100,
      suggestions: [...new Set(rows.map((r) => r.tier).filter((t): t is string => Boolean(t)))],
      hint: 'Sponsors with the same tier are grouped together.',
    },
    { name: 'description', label: 'Description', kind: 'textarea', max: 2000 },
    { name: 'logo_asset_id', label: 'Logo', kind: 'asset', assetKind: 'sponsor_logo' },
    { name: 'website_url', label: 'Website', kind: 'url', max: 2048 },
    orderField,
  ],
  defaults: { display_order: '0' },
  label: (row) => row.name,
  meta: (row) => row.tier,
}

export function SponsorsAdminPage() {
  useTitle('Sponsors')
  return (
    <>
      <PageIntro title="Sponsors" description="Sponsors are grouped by tier in the attendee app." />
      <EntityManager config={sponsorConfig} />
    </>
  )
}

/* ------------------------------------------------- Conference information */

const infoConfig: EntityConfig<InformationRow> = {
  table: 'information_items',
  singular: 'Information item',
  plural: 'Information items',
  order: 'display_order',
  publishable: true,
  sort: byOrder,
  fields: (rows) => [
    { name: 'title', label: 'Title', kind: 'text', required: true, max: 200 },
    {
      name: 'category',
      label: 'Category',
      kind: 'text',
      max: 100,
      suggestions: [...new Set(rows.map((r) => r.category).filter((c): c is string => Boolean(c)))],
      hint: 'Such as Travel, Lodging, Accessibility or Code of conduct. Use Privacy for the privacy notice linked from Help.',
    },
    { name: 'content', label: 'Content', kind: 'textarea', required: true, max: 10000, hint: 'Plain text. Line breaks are kept.' },
    { name: 'is_pending', label: 'Details still to be announced', kind: 'checkbox', hint: 'Shows a "to be announced" label.' },
    orderField,
  ],
  defaults: { display_order: '0' },
  label: (row) => row.title,
  meta: (row) => (
    <>
      {row.category}
      {row.is_pending && <Badge tone="warning">To be announced</Badge>}
    </>
  ),
}

export function InfoAdminPage() {
  useTitle('Conference information')
  return (
    <>
      <PageIntro title="Conference information" description="Travel, lodging, accessibility, policies and other practical information." />
      <EntityManager config={infoConfig} />
    </>
  )
}
