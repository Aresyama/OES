import { CircleAlert, CircleCheck, Plus, TriangleAlert } from 'lucide-react'
import { useFlash } from '../../admin/useFlash'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { AssetListItem, AuditRow, ConferenceRow, InformationRow, ResourceRow } from '../../admin/api'
import { ConfirmDialog, ErrorAlert, Flash, LoadGate, PageIntro, PublicationBadge } from '../../admin/components/common'
import { RecordForm } from '../../admin/components/RecordForm'
import { fromFormValues, toFormValues, type FieldDef, type FormValues } from '../../admin/forms'
import { useAdminConference, useAdminLoad, useAdminSession } from '../../admin/context'
import { classifyAdminError, CONFLICT_MESSAGE } from '../../admin/errors'
import { formatBytes, kindLabels, type AssetKind } from '../../admin/fileChecks'
import { adminPath, type AdminSection } from '../../admin/paths'
import { readinessChecks, type ReadinessItem } from '../../admin/readiness'
import { isHttpUrl } from '../../admin/validation'
import { isValidTimeZone, supportedTimeZones } from '../../admin/zonedTime'
import { Badge } from '../../components/ui/Badge'
import { Button, ButtonLink } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/States'
import { TextInput } from '../../components/ui/TextInput'
import { conferencePath } from '../../conference/paths'
import { formatDateTime } from '../../lib/time'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

function useTitle(title: string) {
  const { conference } = useAdminConference()
  useDocumentTitle(title, `${conference.short_name} administration`)
}

/* -------------------------------------------------------------- Overview */

export function OverviewPage() {
  useTitle('Overview')
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const state = useAdminLoad(async () => {
    const [program, info, resources, announcements, registrants, revoked, members, audit] = await Promise.all([
      api.loadProgram(conference.id),
      api.listRows<InformationRow>('information_items', conference.id, 'display_order'),
      api.listRows<ResourceRow>('resources', conference.id, 'display_order'),
      api.listAnnouncements(conference.id),
      api.count('conference_registrants', conference.id, { registration_status: 'eligible' }),
      api.count('conference_registrants', conference.id, { registration_status: 'revoked' }),
      api.count('conference_memberships', conference.id, { status: 'active' }),
      api.listAudit(conference.id, 8),
    ])
    return { program, info, resources, announcements, registrants, revoked, members, audit, now: Date.now() }
  }, [api, conference])

  return (
    <>
      <PageIntro title="Overview" description={<>Status and readiness for {conference.name}.</>} />
      <LoadGate state={state} label="overview">
        {(data) => {
          const checks = readinessChecks(conference, data.program, data.info, data.resources)
          const now = data.now
          const visibleAnnouncements = data.announcements.filter(
            (a) => a.status === 'published' && (!a.published_at || Date.parse(a.published_at) <= now) && (!a.expires_at || Date.parse(a.expires_at) > now),
          )
          const metrics: Array<[string, number | null, AdminSection]> = [
            ['Published sessions', data.program.sessions.filter((s) => s.status === 'published').length, 'schedule'],
            ['Draft sessions', data.program.sessions.filter((s) => s.status === 'draft').length, 'schedule'],
            ['Canceled sessions', data.program.sessions.filter((s) => s.schedule_status === 'canceled').length, 'schedule'],
            ['Speakers', data.program.speakers.length, 'speakers'],
            ['Visible announcements', visibleAnnouncements.length, 'announcements'],
            ['Eligible registrations', data.registrants, 'attendees'],
            ['Revoked registrations', data.revoked, 'attendees'],
            ['Verified attendees', data.members, 'attendees'],
          ]
          return (
            <>
              <section aria-labelledby="overview-metrics" className="flex flex-col gap-3">
                <h2 id="overview-metrics" className="text-section-heading">
                  At a glance
                </h2>
                <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {metrics.map(([label, value, section]) => (
                    <div key={label} className="flex flex-col gap-1 rounded-card border border-border bg-surface p-3">
                      <dt className="text-meta">{label}</dt>
                      <dd className="text-page-title">
                        <Link to={adminPath(conference.slug, section)} className="underline-offset-4 hover:underline">
                          {value === null ? <span className="text-body text-text-secondary">Unavailable</span> : value.toLocaleString('en-US')}
                        </Link>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
              <Readiness conference={conference} checks={checks} />
              <section aria-labelledby="overview-activity" className="flex flex-col gap-2">
                <h2 id="overview-activity" className="text-section-heading">
                  Recent activity
                </h2>
                <ActivityList rows={data.audit} timeZone={conference.time_zone} />
                <Link to={adminPath(conference.slug, 'activity')} className="min-h-11 content-center self-start font-semibold underline underline-offset-4">
                  View all activity
                </Link>
              </section>
            </>
          )
        }}
      </LoadGate>
    </>
  )
}

function Readiness({ conference, checks }: { conference: ConferenceRow; checks: ReadinessItem[] }) {
  const blocking = checks.filter((c) => c.level === 'required')
  const warnings = checks.filter((c) => c.level === 'warning')
  const icon = { ok: CircleCheck, required: CircleAlert, warning: TriangleAlert }
  const word = { ok: 'Ready', required: 'Required before publishing', warning: 'Recommended' }
  return (
    <section aria-labelledby="overview-readiness" className="flex flex-col gap-3">
      <h2 id="overview-readiness" className="text-section-heading">
        Publication readiness
      </h2>
      <p className="text-body">
        {blocking.length
          ? `${blocking.length} required item(s) must be completed before the conference can be published.`
          : warnings.length
            ? `Ready to publish. ${warnings.length} recommended item(s) remain; they do not block publishing.`
            : 'Everything on the checklist is complete.'}{' '}
        Current status: <PublicationBadge status={conference.status} />
      </p>
      <ul className="flex flex-col gap-2">
        {checks.map((c) => {
          const Icon = icon[c.level]
          return (
            <li key={c.id} className="flex items-start gap-3 rounded-card border border-border bg-surface p-3">
              <Icon aria-hidden="true" size={20} className={c.level === 'ok' ? 'text-success' : c.level === 'required' ? 'text-error' : 'text-warning'} />
              <div className="flex grow flex-col">
                <p className="text-label font-semibold">
                  {c.label} <span className="text-meta font-normal">({word[c.level]})</span>
                </p>
                <p className="text-meta">{c.detail}</p>
              </div>
              {c.level !== 'ok' && (
                <Link to={adminPath(conference.slug, c.section)} className="min-h-11 content-center text-label font-semibold underline underline-offset-4">
                  Fix <span className="sr-only">{c.label}</span>
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/* -------------------------------------------------------------- Settings */

type RegistrationLink = { label: string; url: string }

const settingsFields = (timeZones: string[]): readonly FieldDef[] => [
  { name: 'name', label: 'Conference name', kind: 'text', required: true, max: 200 },
  { name: 'short_name', label: 'Short name', kind: 'text', required: true, max: 100, hint: 'Used where space is limited.' },
  { name: 'year', label: 'Year', kind: 'integer', min: 2000, maxValue: 2200 },
  { name: 'start_date', label: 'Start date', kind: 'date' },
  { name: 'end_date', label: 'End date', kind: 'date' },
  { name: 'time_zone', label: 'Time zone', kind: 'text', required: true, suggestions: timeZones, hint: 'IANA name, such as America/Los_Angeles. All session times are shown in this time zone.' },
  { name: 'location', label: 'Location', kind: 'text', max: 300 },
  { name: 'description', label: 'Description', kind: 'textarea', max: 5000 },
  { name: 'welcome_message', label: 'Welcome message', kind: 'textarea', max: 5000, hint: 'Shown on the home page.' },
  { name: 'registration_url', label: 'Main registration link', kind: 'url', max: 2048, hint: 'External registration site. The app never processes payments.' },
  { name: 'contact_name', label: 'Organizer contact name', kind: 'text', max: 200 },
  { name: 'contact_email', label: 'Organizer contact email', kind: 'email', max: 320, hint: 'Public. Shown to attendees in Help.' },
  { name: 'evaluation_url', label: 'Evaluation link', kind: 'url', max: 2048 },
  { name: 'logo_asset_id', label: 'Conference logo', kind: 'asset', assetKind: 'conference_logo' },
  { name: 'primary_color', label: 'Primary color', kind: 'color' },
  { name: 'secondary_color', label: 'Secondary color', kind: 'color' },
  { name: 'accent_color', label: 'Accent color', kind: 'color', hint: 'Decorative only.' },
  { name: 'subtle_color', label: 'Subtle color', kind: 'color' },
  { name: 'background_color', label: 'Background color', kind: 'color' },
]

function linksFrom(value: unknown): RegistrationLink[] {
  return Array.isArray(value)
    ? value.filter((v): v is RegistrationLink => typeof v === 'object' && v !== null && 'label' in v && 'url' in v).map((v) => ({ label: String(v.label), url: String(v.url) }))
    : []
}

export function SettingsPage() {
  useTitle('Settings')
  const { api } = useAdminSession()
  const { conference, setConference, reload } = useAdminConference()
  const fields = useMemo(() => settingsFields(supportedTimeZones()), [])
  const [links, setLinks] = useState<RegistrationLink[]>(() => linksFrom(conference.registration_links))
  const [keep, setKeep] = useState<FormValues | null>(null)
  const [flash, setFlash] = useFlash()
  const [statusAction, setStatusAction] = useState<'published' | 'draft' | 'archived' | null>(null)
  const [busy, setBusy] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)
  const initialLinks = linksFrom(conference.registration_links)

  const save = async (values: FormValues): Promise<string | null> => {
    const data = fromFormValues(fields, values)
    try {
      const result = await api.updateConference(conference.id, conference.updated_at, {
        ...data,
        registration_links: links.map((l) => ({ label: l.label.trim(), url: l.url.trim() })),
      } as Partial<ConferenceRow>)
      if (result.status === 'conflict') {
        setKeep(values)
        await reload()
        return CONFLICT_MESSAGE
      }
      setKeep(null)
      setConference(result.row!)
      setFlash('Settings saved.')
      return null
    } catch (error) {
      return classifyAdminError(error).message
    }
  }

  const changeStatus = async () => {
    if (!statusAction || busy) return
    setBusy(true)
    setStatusError(null)
    try {
      const result = await api.updateConference(conference.id, conference.updated_at, { status: statusAction })
      if (result.status === 'conflict') {
        await reload()
        setStatusError(CONFLICT_MESSAGE)
        return
      }
      setConference(result.row!)
      setFlash(statusAction === 'published' ? 'Conference published.' : statusAction === 'archived' ? 'Conference archived.' : 'Conference moved to draft.')
      setStatusAction(null)
    } catch (error) {
      setStatusError(classifyAdminError(error).message)
    } finally {
      setBusy(false)
    }
  }

  const linkErrors = links.map((l) => ({
    label: l.label.trim() ? (l.label.length > 100 ? 'Use at most 100 characters.' : undefined) : 'Enter a label.',
    url: isHttpUrl(l.url.trim()) ? undefined : 'Enter a web address starting with https:// or http://.',
  }))

  return (
    <>
      <PageIntro title="Settings" description="Conference identity, dates, branding, contact and registration links." />
      <Flash message={flash} />
      <section aria-labelledby="settings-status" className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
        <h2 id="settings-status" className="text-section-heading">
          Publication
        </h2>
        <p className="text-body">
          Status: <PublicationBadge status={conference.status} />
          {conference.published_at && <span className="text-meta"> · first published {formatDateTime(conference.published_at, conference.time_zone)}</span>}
        </p>
        <p className="text-meta">
          Publishing makes the conference and its published content visible to everyone at{' '}
          <a href={conferencePath(conference.slug)} target="_blank" rel="noreferrer" className="underline underline-offset-4">
            {conferencePath(conference.slug)}
          </a>
          . Content stays in draft until you publish each item.
        </p>
        <div className="flex flex-wrap gap-2">
          {conference.status !== 'published' && <Button onClick={() => setStatusAction('published')}>Publish conference</Button>}
          {conference.status === 'published' && (
            <Button variant="secondary" onClick={() => setStatusAction('draft')}>
              Unpublish
            </Button>
          )}
          {conference.status !== 'archived' && (
            <Button variant="ghost" onClick={() => setStatusAction('archived')}>
              Archive
            </Button>
          )}
        </div>
      </section>
      <RecordForm
        key={conference.updated_at}
        title="Conference details"
        fields={fields}
        initial={toFormValues(fields, conference as unknown as Record<string, unknown>)}
        keepValues={keep}
        conferenceId={conference.id}
        submitLabel="Save settings"
        validate={(values) => {
          const e: Record<string, string> = {}
          if (!isValidTimeZone(String(values.time_zone).trim())) e.time_zone = 'Enter a valid IANA time zone, such as America/Los_Angeles.'
          if (Boolean(values.start_date) !== Boolean(values.end_date)) e.end_date = 'Enter both dates, or neither.'
          if (values.start_date && values.end_date && String(values.end_date) < String(values.start_date)) e.end_date = 'The end date must be on or after the start date.'
          if (conference.status === 'published' && (!values.start_date || !values.end_date)) e.start_date = 'A published conference needs dates.'
          if (linkErrors.some((l) => l.label || l.url)) e.registration_links = 'Fix the registration links.'
          return e
        }}
        onSubmit={save}
        onCancel={() => {
          setLinks(initialLinks)
          void reload()
        }}
      >
        <fieldset className="flex flex-col gap-3 rounded-card border border-border p-3">
          <legend className="px-1 text-label">Additional registration links</legend>
          <p className="text-meta">Up to 10 labeled links, such as group registration or exhibitor registration.</p>
          {links.map((link, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
              <TextInput
                label={`Link ${index + 1} label`}
                value={link.label}
                maxLength={100}
                error={linkErrors[index]?.label}
                onChange={(e) => setLinks((list) => list.map((l, i) => (i === index ? { ...l, label: e.target.value } : l)))}
              />
              <TextInput
                label={`Link ${index + 1} web address`}
                type="url"
                value={link.url}
                maxLength={2048}
                error={linkErrors[index]?.url}
                onChange={(e) => setLinks((list) => list.map((l, i) => (i === index ? { ...l, url: e.target.value } : l)))}
              />
              <Button variant="ghost" onClick={() => setLinks((list) => list.filter((_, i) => i !== index))}>
                Remove <span className="sr-only">link {index + 1}</span>
              </Button>
            </div>
          ))}
          {links.length < 10 && (
            <div>
              <Button variant="secondary" size="sm" icon={<Plus aria-hidden="true" size={16} />} onClick={() => setLinks((list) => [...list, { label: '', url: '' }])}>
                Add link
              </Button>
            </div>
          )}
        </fieldset>
      </RecordForm>
      <ConfirmDialog
        open={statusAction !== null}
        title={statusAction === 'published' ? 'Publish the conference?' : statusAction === 'archived' ? 'Archive the conference?' : 'Unpublish the conference?'}
        description={
          statusAction === 'published'
            ? 'The conference and every published item become publicly visible. Check the readiness list on the Overview first.'
            : statusAction === 'archived'
              ? 'The conference is hidden from attendees. You can still view and edit it here.'
              : 'The conference and all its content are hidden from attendees until you publish it again.'
        }
        confirmLabel={statusAction === 'published' ? 'Publish' : statusAction === 'archived' ? 'Archive' : 'Unpublish'}
        tone={statusAction === 'published' ? 'default' : 'danger'}
        busy={busy}
        error={statusError}
        onConfirm={() => void changeStatus()}
        onCancel={() => setStatusAction(null)}
      />
    </>
  )
}

/* -------------------------------------------------------------- Activity */

const entityLabels: Record<string, string> = {
  conference: 'Conference',
  session: 'Session',
  session_speaker: 'Session speakers',
  conference_day: 'Day',
  session_type: 'Session type',
  track: 'Track',
  venue: 'Venue',
  room: 'Room',
  speaker: 'Speaker',
  announcement: 'Announcement',
  resource: 'Resource',
  sponsor: 'Sponsor',
  information_item: 'Information item',
  conference_asset: 'File',
  conference_registrant: 'Registration',
  registration_source: 'Registration source',
  registration_import: 'Registration import',
  conference_membership: 'Attendee access',
}

function describeAction(action: string): string {
  const [, verb = action] = action.split('.')
  return verb.replace(/_/g, ' ')
}

function ActivityList({ rows, timeZone }: { rows: AuditRow[]; timeZone: string }) {
  if (rows.length === 0) return <p className="text-meta">No activity recorded yet.</p>
  return (
    <ul className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-col gap-0.5 p-3 sm:flex-row sm:justify-between">
          <p className="text-body">
            <span className="font-semibold">{entityLabels[row.entity_type] ?? row.entity_type}</span> {describeAction(row.action)}
          </p>
          <p className="text-meta">
            <time dateTime={row.occurred_at}>{formatDateTime(row.occurred_at, timeZone)}</time>
          </p>
        </li>
      ))}
    </ul>
  )
}

export function ActivityPage() {
  useTitle('Activity')
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const state = useAdminLoad(() => api.listAudit(conference.id, 200), [api, conference.id])
  const [type, setType] = useState('')
  return (
    <>
      <PageIntro
        title="Activity"
        description="The latest 200 administrative changes. Records show what changed and when, without personal details or content."
      />
      <LoadGate state={state} label="activity">
        {(rows) => {
          const types = [...new Set(rows.map((r) => r.entity_type))]
          return (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by item type">
                <Button size="sm" variant={type === '' ? 'primary' : 'secondary'} aria-pressed={type === ''} onClick={() => setType('')}>
                  All
                </Button>
                {types.map((t) => (
                  <Button key={t} size="sm" variant={type === t ? 'primary' : 'secondary'} aria-pressed={type === t} onClick={() => setType(t)}>
                    {entityLabels[t] ?? t}
                  </Button>
                ))}
              </div>
              <ActivityList rows={rows.filter((r) => !type || r.entity_type === type)} timeZone={conference.time_zone} />
            </>
          )
        }}
      </LoadGate>
    </>
  )
}

/* ----------------------------------------------------------------- Files */

export function FilesPage() {
  useTitle('Files')
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const state = useAdminLoad(() => api.listAssets(conference.id), [api, conference.id])
  const [pending, setPending] = useState<AssetListItem | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useFlash()

  const remove = async () => {
    if (!pending || busy) return
    setBusy(true)
    setError(null)
    try {
      await api.removeAsset(conference.id, pending.id)
      state.setData((list) => list.filter((a) => a.id !== pending.id))
      setFlash('File removed.')
      setPending(null)
    } catch (cause) {
      setError(classifyAdminError(cause).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageIntro
        title="Files"
        description="Logos, speaker photos, sponsor logos and PDFs uploaded for this conference. Files are stored privately; attendees receive short-lived links only for files used by published content. Files still in use cannot be removed."
      />
      <Flash message={flash} />
      <LoadGate state={state} label="files">
        {(assets) =>
          assets.length === 0 ? (
            <EmptyState title="No files yet" description="Upload files from Settings, Speakers, Sponsors or Resources." />
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Files">
              {assets.map((asset) => (
                <li key={asset.id} className="flex flex-col gap-2 rounded-card border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="text-label font-semibold break-all">{asset.label}</p>
                    <p className="flex flex-wrap gap-2 text-meta">
                      <span>{kindLabels[asset.kind as AssetKind] ?? asset.kind}</span>
                      <span>{formatBytes(asset.byte_size)}</span>
                      {asset.width && asset.height && (
                        <span>
                          {asset.width} × {asset.height}
                        </span>
                      )}
                      <span>Uploaded {formatDateTime(asset.created_at, conference.time_zone)}</span>
                      {asset.status !== 'ready' && <Badge tone="warning">Unfinished upload</Badge>}
                      {asset.in_use ? <Badge tone="info">In use</Badge> : <Badge tone="neutral">Not used</Badge>}
                    </p>
                  </div>
                  {!asset.in_use && (
                    <Button variant="ghost" size="sm" onClick={() => { setError(null); setPending(asset) }}>
                      Remove <span className="sr-only">{asset.label}</span>
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </LoadGate>
      <ConfirmDialog
        open={pending !== null}
        title="Remove this file?"
        description={pending ? `"${pending.label}" will be permanently deleted from storage.` : ''}
        confirmLabel="Remove file"
        tone="danger"
        busy={busy}
        error={error}
        onConfirm={() => void remove()}
        onCancel={() => setPending(null)}
      />
    </>
  )
}

/* --------------------------------------------------------- Draft preview */

export function DraftPreviewPage() {
  useTitle('Draft preview')
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const state = useAdminLoad(() => api.loadProgram(conference.id), [api, conference.id])
  return (
    <>
      <PageIntro
        title="Draft preview"
        description="Shows what is published and what is still in draft. Only published items are visible in the attendee app; drafts are never shown to attendees."
        action={
          <ButtonLink to={conferencePath(conference.slug)} target="_blank" rel="noreferrer" variant="secondary">
            Open attendee app <span className="sr-only">(new tab)</span>
          </ButtonLink>
        }
      />
      {conference.status !== 'published' && (
        <ErrorAlert error="The conference itself is not published, so attendees cannot see any of its content yet." />
      )}
      <LoadGate state={state} label="preview">
        {(program) => {
          const groups: Array<[string, Array<{ id: string; label: string; status: string }>]> = [
            ['Days', program.days.map((d) => ({ id: d.id, label: `Day ${d.day_number} (${d.date})`, status: d.status }))],
            ['Sessions', program.sessions.map((s) => ({ id: s.id, label: s.title, status: s.status }))],
            ['Speakers', program.speakers.map((s) => ({ id: s.id, label: `${s.first_name} ${s.last_name}`.trim(), status: s.status }))],
            ['Venues', program.venues.map((v) => ({ id: v.id, label: v.name, status: v.status }))],
            ['Rooms', program.rooms.map((r) => ({ id: r.id, label: r.name, status: r.status }))],
          ]
          return (
            <div className="grid gap-4 md:grid-cols-2">
              {groups.map(([title, items]) => {
                const drafts = items.filter((i) => i.status !== 'published')
                return (
                  <section key={title} aria-labelledby={`preview-${title}`} className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4">
                    <h2 id={`preview-${title}`} className="text-section-heading">
                      {title}
                    </h2>
                    <p className="text-meta">
                      {items.length - drafts.length} published · {drafts.length} draft
                    </p>
                    {drafts.length > 0 && (
                      <ul className="flex flex-col gap-1">
                        {drafts.slice(0, 20).map((d) => (
                          <li key={d.id} className="flex items-center justify-between gap-2 text-body">
                            <span className="break-words">{d.label}</span>
                            <PublicationBadge status={d.status} />
                          </li>
                        ))}
                        {drafts.length > 20 && <li className="text-meta">and {drafts.length - 20} more</li>}
                      </ul>
                    )}
                  </section>
                )
              })}
            </div>
          )
        }}
      </LoadGate>
    </>
  )
}
