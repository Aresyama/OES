import { CircleAlert, CircleCheck, Plus, TriangleAlert } from 'lucide-react'
import { useFlash } from '../../admin/useFlash'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { AssetListItem, AuditRow, ConferenceRow, InformationRow, ResourceRow } from '../../admin/api'
import { ConfirmDialog, Flash, LoadGate, PageIntro, PublicationBadge } from '../../admin/components/common'
import { RecordForm } from '../../admin/components/RecordForm'
import { fromFormValues, toFormValues, type FieldDef, type FormValues } from '../../admin/forms'
import { useAdminConference, useAdminLoad, useAdminSession } from '../../admin/context'
import { classifyAdminError, CONFLICT_MESSAGE } from '../../admin/errors'
import { formatBytes, kindLabels, type AssetKind } from '../../admin/fileChecks'
import { validateStoredAsset, validationMessages } from '../../admin/uploads'
import { adminPath, sessionEditorPath, type AdminSection } from '../../admin/paths'
import { lifecycleCopy } from '../../admin/lifecycle'
import { readinessChecks, type ReadinessItem } from '../../admin/readiness'
import { isHttpUrl } from '../../admin/validation'
import { isValidTimeZone, supportedTimeZones } from '../../admin/zonedTime'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button, ButtonLink } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/States'
import { TextInput } from '../../components/ui/TextInput'
import { conferencePath } from '../../conference/paths'
import { formatDateTime } from '../../lib/time'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { ConsequenceList, DirectoryAvailabilitySection, NextConferenceSection } from './LifecyclePages'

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
    const latestImport = await api.listBatches(conference.id).then((rows) => rows[0] ?? null, () => undefined)
    return { program, info, resources, announcements, registrants, revoked, members, audit, latestImport, now: Date.now() }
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
              <section aria-labelledby="overview-actions" className="flex flex-col gap-3">
                <h2 id="overview-actions" className="text-section-heading">
                  Quick actions
                </h2>
                <div className="flex flex-wrap gap-2">
                  <ButtonLink to={sessionEditorPath(conference.slug, 'new')} variant="secondary" size="sm">Add session</ButtonLink>
                  <ButtonLink to={adminPath(conference.slug, 'speakers')} variant="secondary" size="sm">Add speaker</ButtonLink>
                  <ButtonLink to={adminPath(conference.slug, 'locations')} variant="secondary" size="sm">Add location</ButtonLink>
                  <ButtonLink to={adminPath(conference.slug, 'announcements')} variant="secondary" size="sm">Create announcement</ButtonLink>
                  <ButtonLink to={adminPath(conference.slug, 'importRegistrations')} variant="secondary" size="sm">Import registrations</ButtonLink>
                  <ButtonLink to={adminPath(conference.slug, 'settings')} variant="secondary" size="sm">Conference settings</ButtonLink>
                  <ButtonLink to={conferencePath(conference.slug)} target="_blank" rel="noreferrer" variant="secondary" size="sm">
                    View attendee app <span className="sr-only">(new tab)</span>
                  </ButtonLink>
                </div>
              </section>
              <section aria-labelledby="overview-import" className="flex flex-col gap-2">
                <h2 id="overview-import" className="text-section-heading">
                  Latest registration import
                </h2>
                <p className="text-body">
                  {data.latestImport === undefined
                    ? 'Unavailable'
                    : data.latestImport === null
                      ? 'No registrations have been imported yet.'
                      : `${data.latestImport.completed_at ? formatDateTime(data.latestImport.completed_at, conference.time_zone) : 'Not completed'} · ${data.latestImport.rows_read.toLocaleString('en-US')} rows read`}
                </p>
                <Link to={adminPath(conference.slug, 'importHistory')} className="min-h-11 content-center self-start font-semibold underline underline-offset-4">
                  View import history
                </Link>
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
  { name: 'primary_color', label: 'Primary color', kind: 'color', hint: 'Used for buttons and headings with white text. Must be dark enough to read.', contrast: darkOnWhite },
  { name: 'secondary_color', label: 'Secondary color', kind: 'color', hint: 'Used for links and highlights on white.', contrast: darkOnWhite },
  { name: 'accent_color', label: 'Accent color', kind: 'color', hint: 'Decorative only.' },
  { name: 'subtle_color', label: 'Subtle color', kind: 'color', hint: 'Light background for selected items.', contrast: lightBehindText },
  { name: 'background_color', label: 'Background color', kind: 'color', hint: 'Light page background.', contrast: lightBehindText },
]

// Accessibility (WCAG 2.2 AA, 4.5:1): brand colors are paired with white text, and backgrounds with the secondary text color.
const darkOnWhite = { against: '#FFFFFF', min: 4.5, message: 'This color is too light to read on white (needs a contrast of at least 4.5 to 1). Choose a darker color.' }
const lightBehindText = { against: '#596662', min: 4.5, message: 'This color is too dark for text to be readable on it. Choose a lighter color.' }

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
      setFlash(statusAction === 'published' ? 'Conference published.' : statusAction === 'archived' ? 'Conference archived.' : 'Conference returned to draft.')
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
          Attendee address:{' '}
          <a href={conferencePath(conference.slug)} target="_blank" rel="noreferrer" className="underline underline-offset-4">
            {conferencePath(conference.slug)}
          </a>
          . Before, during and after the conference, the attendee app adjusts automatically from the conference dates; the status here
          only changes when you change it.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-meta">
          <li>Published: visible to everyone; content stays in draft until you publish each item.</li>
          <li>Draft: hidden from visitors and attendees. Nothing is deleted.</li>
          <li>Archived: hidden like a draft and marked as finished. Nothing is deleted; administrators keep access.</li>
        </ul>
        <div className="flex flex-wrap gap-2">
          {conference.status !== 'published' && <Button onClick={() => setStatusAction('published')}>Publish conference</Button>}
          {conference.status !== 'draft' && (
            <Button variant="secondary" onClick={() => setStatusAction('draft')}>
              {conference.status === 'archived' ? 'Return to draft' : 'Unpublish (return to draft)'}
            </Button>
          )}
          {conference.status !== 'archived' && (
            <Button variant="ghost" onClick={() => setStatusAction('archived')}>
              Archive
            </Button>
          )}
        </div>
      </section>
      <DirectoryAvailabilitySection />
      <NextConferenceSection />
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
        title={statusAction ? lifecycleCopy[statusAction].title : ''}
        description="What happens:"
        confirmLabel={statusAction ? lifecycleCopy[statusAction].confirm : ''}
        tone={statusAction === 'published' ? 'default' : 'danger'}
        busy={busy}
        error={statusError}
        onConfirm={() => void changeStatus()}
        onCancel={() => setStatusAction(null)}
      >
        {statusAction && <ConsequenceList items={lifecycleCopy[statusAction].consequences} />}
        {statusAction === 'published' && <p className="text-meta">Check the readiness list on the Overview first.</p>}
      </ConfirmDialog>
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
  const [checking, setChecking] = useState<string | null>(null)
  const [checkMessage, setCheckMessage] = useState<string | null>(null)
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

  const recheck = async (asset: AssetListItem) => {
    if (checking) return
    setChecking(asset.id)
    setCheckMessage(null)
    const outcome = await validateStoredAsset(api.client, asset.id)
    setChecking(null)
    if (outcome.ok) setFlash(`"${asset.label}" passed the server check.`)
    else setCheckMessage(`"${asset.label}": ${outcome.message}`)
    await state.reload()
  }

  return (
    <>
      <PageIntro
        title="Files"
        description="Logos, speaker photos, sponsor logos and PDFs uploaded for this conference. Files are stored privately; attendees receive short-lived links only for files used by published content. Every new file is checked by the server before it can be used. Files still in use cannot be removed."
      />
      <Flash message={flash} />
      {checkMessage && (
        <Alert tone="error" live>
          {checkMessage}
        </Alert>
      )}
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
                      {asset.validation_status === 'passed' && <Badge tone="success">Checked</Badge>}
                      {asset.validation_status === 'failed' && <Badge tone="error">Failed server check</Badge>}
                      {asset.validation_status === 'legacy_unverified' && <Badge tone="warning">Not checked by the server</Badge>}
                      {asset.in_use ? <Badge tone="info">In use</Badge> : <Badge tone="neutral">Not used</Badge>}
                    </p>
                    {asset.validation_status === 'failed' && asset.validation_error && (
                      <p className="text-meta text-error">{validationMessages[asset.validation_error] ?? 'The file could not be accepted.'}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {asset.stored && (asset.validation_status === 'legacy_unverified' || (asset.status === 'pending' && asset.validation_status !== 'passed')) && (
                      <Button variant="secondary" size="sm" loading={checking === asset.id} disabled={checking !== null && checking !== asset.id} onClick={() => void recheck(asset)}>
                        Check file <span className="sr-only">{asset.label}</span>
                      </Button>
                    )}
                    {!asset.in_use && (
                      <Button variant="ghost" size="sm" onClick={() => { setError(null); setPending(asset) }}>
                        Remove <span className="sr-only">{asset.label}</span>
                      </Button>
                    )}
                  </div>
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

