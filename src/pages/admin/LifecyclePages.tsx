import { CalendarPlus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { CreateNextConferenceResult, ReuseOptions } from '../../admin/api'
import { ConfirmDialog, ErrorAlert, Flash, LoadGate, PageIntro, UnsavedChangesGuard } from '../../admin/components/common'
import { useAdminConference, useAdminLoad, useAdminSession } from '../../admin/context'
import { classifyAdminError, CONFLICT_MESSAGE, type AdminError } from '../../admin/errors'
import {
  conferenceDayCount,
  defaultReuseOptions,
  directoryCopy,
  notCopied,
  suggestSlug,
  validateNextConference,
  type NextConferenceDraft,
} from '../../admin/lifecycle'
import { adminPath } from '../../admin/paths'
import { useFlash } from '../../admin/useFlash'
import { supportedTimeZones } from '../../admin/zonedTime'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Checkbox'
import { Select } from '../../components/ui/Select'
import { TextInput } from '../../components/ui/TextInput'
import { formatConferenceDates } from '../../conference/format'
import { conferencePath } from '../../conference/paths'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { bypassUnsavedGuard } from '../../profile/unsavedGuard'

export function ConsequenceList({ items }: { items: readonly string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5 text-body">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

/* ---------------------------------------------------------- Directory */

/** Settings section: open or close directory browsing for this conference (enforced by RLS). */
export function DirectoryAvailabilitySection() {
  const { api } = useAdminSession()
  const { conference, setConference, reload } = useAdminConference()
  const [action, setAction] = useState<'open' | 'close' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useFlash()
  const open = conference.directory_open

  const confirm = async () => {
    if (!action || busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await api.updateConference(conference.id, conference.updated_at, { directory_open: action === 'open' })
      if (result.status === 'conflict') {
        await reload()
        setError(CONFLICT_MESSAGE)
        return
      }
      setConference(result.row!)
      setFlash(action === 'open' ? 'The attendee directory is open again.' : 'The attendee directory is closed.')
      setAction(null)
    } catch (e) {
      setError(classifyAdminError(e).message)
    } finally {
      setBusy(false)
    }
  }

  const copy = action === 'open' ? directoryCopy.open : directoryCopy.close
  return (
    <section aria-labelledby="settings-directory" className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <h2 id="settings-directory" className="text-section-heading">
        Attendee directory
      </h2>
      <Flash message={flash} />
      <p className="text-body">
        Directory: <Badge tone={open ? 'success' : 'warning'}>{open ? 'Open' : 'Closed'}</Badge>
      </p>
      <p className="text-meta">
        {open
          ? 'Verified attendees can browse attendees who chose to be listed. Closing the directory does not unpublish the conference.'
          : `${directoryCopy.closedNotice} Attendees see this message instead of listings. Schedules, agendas and resources are unaffected.`}
      </p>
      <div>
        <Button variant={open ? 'secondary' : 'primary'} onClick={() => setAction(open ? 'close' : 'open')}>
          {open ? 'Close directory' : 'Reopen directory'}
        </Button>
      </div>
      <ConfirmDialog
        open={action !== null}
        title={copy.title}
        description="What happens:"
        confirmLabel={copy.confirm}
        tone={action === 'close' ? 'danger' : 'default'}
        busy={busy}
        error={error}
        onConfirm={() => void confirm()}
        onCancel={() => {
          setAction(null)
          setError(null)
        }}
      >
        <ConsequenceList items={copy.consequences} />
      </ConfirmDialog>
    </section>
  )
}

/* ---------------------------------------------------- Next conference */

/** Settings section shown only to accounts with creation authority for this conference's organization. */
export function NextConferenceSection() {
  const { creatorOrganizations } = useAdminSession()
  const { conference } = useAdminConference()
  if (!creatorOrganizations.includes(conference.organization_id)) return null
  return (
    <section aria-labelledby="settings-next" className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <h2 id="settings-next" className="text-section-heading">
        Next conference
      </h2>
      <p className="text-meta">
        Start a new draft conference that reuses this conference's colors, session types, tracks and, if you choose, venues, rooms and general
        information. Sessions, people, registrations and attendee data are never copied. This conference is not changed.
      </p>
      <div>
        <ButtonLink to={adminPath(conference.slug, 'createNext')} variant="secondary" icon={<CalendarPlus aria-hidden="true" size={18} />}>
          Create next conference
        </ButtonLink>
      </div>
    </section>
  )
}

type Step = 'details' | 'configuration' | 'review' | 'done'
const STEPS: Array<{ id: Exclude<Step, 'done'>; label: string }> = [
  { id: 'details', label: 'Details' },
  { id: 'configuration', label: 'Configuration' },
  { id: 'review', label: 'Review and create' },
]

const newKey = () => crypto.randomUUID()

const optionLabels: Array<{ key: keyof ReuseOptions; label: string; count?: 'session_types' | 'tracks' | 'venues' | 'rooms' | 'information_items'; hint: string }> = [
  { key: 'brand_colors', label: 'Brand colors', hint: 'Primary, secondary, accent, subtle and background colors. Upload the logo again.' },
  { key: 'session_types', label: 'Session types', count: 'session_types', hint: 'Keynote, panel, workshop and similar.' },
  { key: 'tracks', label: 'Tracks', count: 'tracks', hint: 'Thematic tracks.' },
  { key: 'venues', label: 'Venues', count: 'venues', hint: 'Buildings and sites, with addresses and notes. Check they are still correct.' },
  { key: 'rooms', label: 'Rooms', count: 'rooms', hint: 'Requires venues. Rooms stay linked to their copied venue.' },
  {
    key: 'information',
    label: 'General conference information',
    count: 'information_items',
    hint: 'Copied as drafts; review and publish each item.',
  },
]

/**
 * Create next conference: a short wizard ending in one trusted database
 * operation. The request key is generated once per reviewed set of details,
 * so retrying after an uncertain network response returns the conference that
 * was already created instead of creating a duplicate.
 */
export function CreateNextConferencePage() {
  const session = useAdminSession()
  const { api, assignments, creatorOrganizations } = session
  const { conference } = useAdminConference()
  const navigate = useNavigate()
  useDocumentTitle('Create next conference', `${conference.short_name} administration`)

  const sources = useMemo(
    () => assignments.filter((a) => a.slug && a.organizationId && creatorOrganizations.includes(a.organizationId)),
    [assignments, creatorOrganizations],
  )
  const [step, setStep] = useState<Step>('details')
  const [draft, setDraft] = useState<NextConferenceDraft>({
    sourceConferenceId: sources.some((s) => s.conferenceId === conference.id) ? conference.id : (sources[0]?.conferenceId ?? ''),
    name: '',
    shortName: '',
    slug: '',
    startDate: '',
    endDate: '',
    timeZone: conference.time_zone,
  })
  const [options, setOptions] = useState<ReuseOptions>(defaultReuseOptions)
  const [touched, setTouched] = useState(false)
  const [key, setKey] = useState(newKey)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AdminError | null>(null)
  const [result, setResult] = useState<CreateNextConferenceResult | null>(null)
  const [opening, setOpening] = useState(false)

  // Move focus to the new step's heading so keyboard and screen reader users follow the wizard.
  const stepHeading = useRef<HTMLHeadingElement>(null)
  const firstStep = useRef(true)
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false
      return
    }
    stepHeading.current?.focus()
  }, [step])

  const errors = validateNextConference(draft)
  const showErrors = touched ? errors : {}
  const source = useAdminLoad(() => api.loadReusableConfiguration(draft.sourceConferenceId), [api, draft.sourceConferenceId])
  const timeZones = useMemo(() => {
    const zones = supportedTimeZones()
    return zones.includes(draft.timeZone) || !draft.timeZone ? zones : [draft.timeZone, ...zones]
  }, [draft.timeZone])

  // Any change to the details or the copy choices is a new request.
  const update = (values: Partial<NextConferenceDraft>) => {
    setDraft((d) => ({ ...d, ...values }))
    setKey(newKey())
    setError(null)
  }
  const toggle = (option: keyof ReuseOptions, value: boolean) => {
    setOptions((o) => {
      const next = { ...o, [option]: value }
      if (option === 'venues' && !value) next.rooms = false
      if (option === 'rooms' && value) next.venues = true
      return next
    })
    setKey(newKey())
    setError(null)
  }

  if (sources.length === 0) {
    return (
      <>
        <PageIntro title="Create next conference" />
        <Alert tone="info">
          Your account is not authorized to create conferences. Creating a conference needs a separate grant from the project owner; being a
          conference administrator is not enough.
        </Alert>
        <Link to={adminPath(conference.slug, 'settings')} className="self-start font-semibold underline underline-offset-4">
          Back to settings
        </Link>
      </>
    )
  }

  const create = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const created = await api.createNextConference({
        sourceConferenceId: draft.sourceConferenceId,
        idempotencyKey: key,
        name: draft.name.trim(),
        shortName: draft.shortName.trim(),
        slug: draft.slug.trim(),
        startDate: draft.startDate,
        endDate: draft.endDate,
        timeZone: draft.timeZone,
        options,
      })
      setResult(created)
      setStep('done')
    } catch (e) {
      // The same key is kept: retrying after an uncertain response cannot create a second conference.
      setError(classifyAdminError(e))
    } finally {
      setBusy(false)
    }
  }

  const openNew = async () => {
    if (!result || opening) return
    setOpening(true)
    await session.reloadAssignments()
    setOpening(false)
    void navigate(adminPath(result.slug), { state: bypassUnsavedGuard })
  }

  const sourceName = sources.find((s) => s.conferenceId === draft.sourceConferenceId)?.name ?? ''
  const route = draft.slug.trim() ? conferencePath(draft.slug.trim()) : null
  const days = conferenceDayCount(draft.startDate, draft.endDate)
  const dirty = step !== 'done' && (draft.name !== '' || draft.slug !== '' || draft.startDate !== '')

  return (
    <>
      <PageIntro
        title="Create next conference"
        description="Prepare a new draft conference for a future year. The current conference is not changed."
      />
      <UnsavedChangesGuard when={dirty && !busy} />
      {step !== 'done' && (
        <ol aria-label="Steps" className="flex flex-wrap gap-2 text-meta">
          {STEPS.map((s, i) => (
            <li key={s.id} aria-current={s.id === step ? 'step' : undefined} className={s.id === step ? 'font-semibold text-text' : undefined}>
              {i + 1}. {s.label}
              {i < STEPS.length - 1 && <span aria-hidden="true"> ›</span>}
            </li>
          ))}
        </ol>
      )}

      {step === 'details' && (
        <form
          noValidate
          className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4"
          onSubmit={(e) => {
            e.preventDefault()
            setTouched(true)
            if (Object.keys(errors).length === 0) setStep('configuration')
          }}
        >
          <h2 ref={stepHeading} tabIndex={-1} className="text-section-heading">
            Step 1 of 3: Details
          </h2>
          <Select
            label="Start from"
            hint="Only conferences you administer and may copy from are listed."
            value={draft.sourceConferenceId}
            error={showErrors.sourceConferenceId}
            options={sources.map((s) => ({ value: s.conferenceId, label: `${s.name ?? s.slug} (${formatConferenceDates(s)})` }))}
            onChange={(e) => update({ sourceConferenceId: e.target.value })}
          />
          <TextInput
            label="New conference name"
            required
            maxLength={200}
            value={draft.name}
            error={showErrors.name}
            hint="Include the year, for example: Annual Conference 2028"
            onChange={(e) => update({ name: e.target.value })}
          />
          <TextInput
            label="Short name"
            required
            maxLength={100}
            value={draft.shortName}
            error={showErrors.shortName}
            onChange={(e) => update({ shortName: e.target.value })}
          />
          <div className="flex flex-col gap-2">
            <TextInput
              label="Web address (slug)"
              required
              maxLength={64}
              value={draft.slug}
              error={showErrors.slug}
              hint="Lowercase letters, numbers and hyphens. Must not be used by any other conference."
              onChange={(e) => update({ slug: e.target.value.toLowerCase() })}
            />
            {!draft.slug && draft.shortName.trim() && (
              <div>
                <Button variant="ghost" size="sm" onClick={() => update({ slug: suggestSlug(draft.shortName) })}>
                  Use “{suggestSlug(draft.shortName)}”
                </Button>
              </div>
            )}
            <p className="text-meta">
              Attendee address: <span className="font-semibold">{route ?? '/c/…'}</span>
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextInput
              label="Start date"
              type="date"
              required
              value={draft.startDate}
              error={showErrors.startDate}
              onChange={(e) => update({ startDate: e.target.value })}
            />
            <TextInput
              label="End date"
              type="date"
              required
              value={draft.endDate}
              error={showErrors.endDate}
              onChange={(e) => update({ endDate: e.target.value })}
            />
          </div>
          <p className="text-meta">Enter confirmed dates only. Dates are never copied from the previous conference.</p>
          <Select
            label="Time zone"
            value={draft.timeZone}
            error={showErrors.timeZone}
            options={timeZones.map((z) => ({ value: z, label: z }))}
            onChange={(e) => update({ timeZone: e.target.value })}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Continue</Button>
            <ButtonLink to={adminPath(conference.slug, 'settings')} variant="ghost">
              Cancel
            </ButtonLink>
          </div>
        </form>
      )}

      {step === 'configuration' && (
        <section aria-labelledby="next-config" className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4">
          <h2 id="next-config" ref={stepHeading} tabIndex={-1} className="text-section-heading">
            Step 2 of 3: Configuration to reuse
          </h2>
          <p className="text-meta">From {sourceName}. Copies get new identities; editing them never changes the previous conference.</p>
          <LoadGate state={source} label="configuration">
            {(data) => (
              <fieldset className="flex flex-col gap-3">
                <legend className="sr-only">Configuration to copy</legend>
                {optionLabels.map((o) => (
                  <Checkbox
                    key={o.key}
                    label={`${o.label}${o.count ? ` (${data.counts[o.count]})` : ''}`}
                    description={o.hint}
                    checked={options[o.key]}
                    onChange={(e) => toggle(o.key, e.target.checked)}
                  />
                ))}
              </fieldset>
            )}
          </LoadGate>
          <p className="text-meta">You can also start without copying anything.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setStep('review')} disabled={source.status !== 'ready'}>
              Continue
            </Button>
            <Button variant="ghost" onClick={() => setStep('details')}>
              Back
            </Button>
          </div>
        </section>
      )}

      {step === 'review' && (
        <section aria-labelledby="next-review" className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4">
          <h2 id="next-review" ref={stepHeading} tabIndex={-1} className="text-section-heading">
            Step 3 of 3: Review and create
          </h2>
          <dl className="grid gap-x-4 gap-y-2 text-body sm:grid-cols-[auto_1fr]">
            <dt className="font-semibold">Name</dt>
            <dd>
              {draft.name.trim()} ({draft.shortName.trim()})
            </dd>
            <dt className="font-semibold">Attendee address</dt>
            <dd className="break-all">{route}</dd>
            <dt className="font-semibold">Dates</dt>
            <dd>
              {formatConferenceDates({ startDate: draft.startDate, endDate: draft.endDate })} ({days} draft day{days === 1 ? '' : 's'} will be created)
            </dd>
            <dt className="font-semibold">Time zone</dt>
            <dd>{draft.timeZone}</dd>
            <dt className="font-semibold">Starts from</dt>
            <dd>{sourceName} (not changed)</dd>
            <dt className="font-semibold">Status</dt>
            <dd>Draft (hidden from attendees until you publish it)</dd>
          </dl>
          {source.status === 'ready' && (
            <div className="flex flex-col gap-1">
              <h3 className="text-label font-semibold">Will be copied</h3>
              <ul className="list-disc space-y-1 pl-5 text-body">
                {optionLabels.filter((o) => options[o.key]).length === 0 && <li>Nothing (empty configuration)</li>}
                {optionLabels
                  .filter((o) => options[o.key])
                  .map((o) => (
                    <li key={o.key}>
                      {o.label}
                      {o.count ? `: ${source.data.counts[o.count]}` : ''}
                      {o.key === 'information' ? ' (as drafts)' : ''}
                    </li>
                  ))}
              </ul>
            </div>
          )}
          <div className="flex flex-col gap-1">
            <h3 className="text-label font-semibold">Never copied</h3>
            <ul className="list-disc space-y-1 pl-5 text-meta">
              {notCopied.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <Alert tone="info">Review all copied information before publishing the new conference.</Alert>
          <ErrorAlert error={error} />
          {error && (error.kind === 'network' || error.kind === 'unavailable' || error.kind === 'unknown') && (
            <p className="text-meta">It is safe to try again: if the conference was already created, it is not created twice.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void create()} loading={busy}>
              {error && (error.kind === 'network' || error.kind === 'unavailable' || error.kind === 'unknown') ? 'Try again' : 'Create draft conference'}
            </Button>
            <Button variant="ghost" onClick={() => setStep('configuration')} disabled={busy}>
              Back
            </Button>
            {error?.hint === 'slug_taken' && (
              <Button variant="secondary" onClick={() => setStep('details')}>
                Change web address
              </Button>
            )}
          </div>
        </section>
      )}

      {step === 'done' && result && (
        <section aria-labelledby="next-done" className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4">
          <h2 id="next-done" ref={stepHeading} className="text-section-heading" tabIndex={-1}>
            Draft conference created
          </h2>
          <Alert tone="success" live>
            {draft.name.trim()} was created as a draft at {conferencePath(result.slug)}.
          </Alert>
          <ul className="list-disc space-y-1 pl-5 text-body">
            <li>{result.counts.days} conference day(s), as drafts</li>
            <li>{result.counts.session_types} session type(s)</li>
            <li>{result.counts.tracks} track(s)</li>
            <li>{result.counts.venues} venue(s)</li>
            <li>{result.counts.rooms} room(s)</li>
            <li>{result.counts.information_items} information item(s), as drafts</li>
            <li>No sessions, speakers, sponsors, registrations or attendees</li>
          </ul>
          <p className="text-meta">Next: upload the logo, add registration links, build the program and review copied information.</p>
          <div>
            <Button onClick={() => void openNew()} loading={opening}>
              Open the new draft conference
            </Button>
          </div>
        </section>
      )}
    </>
  )
}
