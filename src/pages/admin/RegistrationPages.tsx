import { useUnsavedWork } from '../../pwa/unsavedWork'
import { FileUp, Plus, Upload } from 'lucide-react'
import { useFlash } from '../../admin/useFlash'
import { useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { BatchRow, ImportCommitResponse, ImportPreviewResponse, ImportRowInput, RegistrantRow, SourceRow } from '../../admin/api'
import { ConfirmDialog, ErrorAlert, Flash, LoadGate, PageIntro } from '../../admin/components/common'
import { useAdminConference, useAdminLoad, useAdminSession } from '../../admin/context'
import { classifyAdminError } from '../../admin/errors'
import { parseCsv } from '../../admin/import/csv'
import {
  columnRoleLabels,
  detectMapping,
  extractRows,
  mappingProblems,
  PREFERRED_SHEET,
  statusKey,
  type ColumnMapping,
  type ColumnRole,
} from '../../admin/import/mapping'
import { checkRowLimits, IMPORT_LIMITS, ImportFileError, type ParsedWorkbook } from '../../admin/import/sheet'
import { parseXlsx } from '../../admin/import/xlsx'
import { adminPath } from '../../admin/paths'
import { isEmail } from '../../admin/validation'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Checkbox'
import { Dialog } from '../../components/ui/Dialog'
import { SearchInput } from '../../components/ui/SearchInput'
import { Select } from '../../components/ui/Select'
import { EmptyState } from '../../components/ui/States'
import { TextInput } from '../../components/ui/TextInput'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatDateTime } from '../../lib/time'

function useTitle(title: string) {
  const { conference } = useAdminConference()
  useDocumentTitle(title, `${conference.short_name} administration`)
}

const revokeReasons = [
  { value: 'registration_canceled', label: 'Registration canceled' },
  { value: 'not_eligible', label: 'Not eligible' },
  { value: 'duplicate', label: 'Duplicate registration' },
  { value: 'entered_in_error', label: 'Entered in error' },
  { value: 'other', label: 'Other' },
]
const reasonLabel = (value: string | null) =>
  value === 'source_status' ? 'Registration source status' : (revokeReasons.find((r) => r.value === value)?.label ?? null)

const meaningOptions = [
  { value: 'eligible', label: 'Eligible to attend' },
  { value: 'revoke', label: 'Not attending (propose revoking access)' },
  { value: 'ignore', label: 'Ignore (no change)' },
]

/* ------------------------------------------------------------- Attendees */

type Membership = { registrant_id: string; status: string; verified_at: string | null }
type Observation = { registrant_id: string; source_id: string; last_status: string | null; last_meaning: string | null; last_seen_at: string }

type Dialogs =
  | { kind: 'add' }
  | { kind: 'edit'; row: RegistrantRow }
  | { kind: 'revoke'; row: RegistrantRow }
  | { kind: 'reinstate'; row: RegistrantRow }
  | null

export function AttendeesAdminPage() {
  useTitle('Attendees')
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const state = useAdminLoad(() => api.listRegistrants(conference.id), [api, conference.id])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [dialog, setDialog] = useState<Dialogs>(null)
  const [flash, setFlash] = useFlash()

  const replace = (row: RegistrantRow) =>
    state.setData((d) => ({ ...d, registrants: d.registrants.some((r) => r.id === row.id) ? d.registrants.map((r) => (r.id === row.id ? row : r)) : [...d.registrants, row] }))

  return (
    <>
      <PageIntro
        title="Attendees"
        description="Registrations decide who can verify as an attendee. Importing or adding a registration never creates accounts, profiles or directory listings."
        action={
          <>
            <ButtonLink to={adminPath(conference.slug, 'importRegistrations')} icon={<Upload aria-hidden="true" size={18} />}>
              Import registrations
            </ButtonLink>
            <Button variant="secondary" icon={<Plus aria-hidden="true" size={18} />} onClick={() => setDialog({ kind: 'add' })}>
              Add registration
            </Button>
          </>
        }
      />
      <Flash message={flash} />
      <p>
        <Link to={adminPath(conference.slug, 'importHistory')} className="font-semibold underline underline-offset-4">
          Import history and registration sources
        </Link>
      </p>
      <LoadGate state={state} label="registrations">
        {(data) => {
          const memberships = new Map((data.memberships as Membership[]).map((m) => [m.registrant_id, m]))
          const observations = data.observations as Observation[]
          const sourceName = new Map(data.sources.map((s) => [s.id, s.name]))
          const q = query.trim().toLowerCase()
          const rows = data.registrants
            .filter((r) => !q || (r.normalized_email ?? '').includes(q) || (r.full_name ?? '').toLowerCase().includes(q))
            .filter((r) => {
              const m = memberships.get(r.id)
              if (filter === 'eligible') return r.registration_status === 'eligible'
              if (filter === 'revoked') return r.registration_status === 'revoked'
              if (filter === 'verified') return m?.status === 'active'
              if (filter === 'unclaimed') return !m
              if (filter === 'manual') return r.access_source === 'manual'
              return true
            })
            .filter((r) => !sourceFilter || observations.some((o) => o.registrant_id === r.id && o.source_id === sourceFilter))
          const shown = rows.slice(0, 200)
          return (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <SearchInput label="Search by email or name" hideLabel={false} value={query} onChange={(e) => setQuery(e.target.value)} />
                <Select
                  label="Show"
                  value={filter}
                  placeholder="All registrations"
                  onChange={(e) => setFilter(e.target.value)}
                  options={[
                    { value: 'eligible', label: 'Eligible' },
                    { value: 'revoked', label: 'Revoked' },
                    { value: 'verified', label: 'Verified attendees' },
                    { value: 'unclaimed', label: 'Not yet verified' },
                    { value: 'manual', label: 'Added manually' },
                  ]}
                />
                <Select
                  label="Registration source"
                  value={sourceFilter}
                  placeholder="All sources"
                  onChange={(e) => setSourceFilter(e.target.value)}
                  options={data.sources.map((s) => ({ value: s.id, label: s.name }))}
                />
              </div>
              <p role="status" className="text-meta">
                {rows.length.toLocaleString('en-US')} of {data.registrants.length.toLocaleString('en-US')} registrations
                {rows.length > shown.length ? `; showing the first ${shown.length}. Search to narrow the list.` : ''}
              </p>
              {shown.length === 0 ? (
                <EmptyState title="No registrations found" description={data.registrants.length ? 'Change the search or filter.' : 'Import registrations or add one manually.'} />
              ) : (
                <ul className="flex flex-col gap-2" aria-label="Registrations">
                  {shown.map((r) => {
                    const m = memberships.get(r.id)
                    const seen = observations.filter((o) => o.registrant_id === r.id)
                    return (
                      <li key={r.id} className="flex flex-col gap-2 rounded-card border border-border bg-surface p-3 md:flex-row md:items-center md:justify-between">
                        <div className="flex min-w-0 flex-col gap-1">
                          <p className="text-label font-semibold break-all">{r.registration_email}</p>
                          {r.full_name && <p className="text-body">{r.full_name}</p>}
                          <div className="flex flex-wrap items-center gap-2 text-meta">
                            {r.registration_status === 'eligible' ? <Badge tone="success">Eligible</Badge> : <Badge tone="error">Revoked</Badge>}
                            {m?.status === 'active' ? <Badge tone="info">Verified attendee</Badge> : m ? <Badge tone="warning">Access revoked</Badge> : <span>Not yet verified</span>}
                            <span>{r.access_source === 'manual' ? 'Added manually' : 'Imported'}</span>
                            {seen.map((o) => (
                              <span key={o.source_id}>
                                {sourceName.get(o.source_id) ?? 'Source'}: {o.last_status ?? 'no status'}
                              </span>
                            ))}
                            {r.registration_status === 'revoked' && reasonLabel(r.revoked_reason) && <span>Reason: {reasonLabel(r.revoked_reason)}</span>}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button variant="secondary" size="sm" onClick={() => setDialog({ kind: 'edit', row: r })}>
                            Edit <span className="sr-only">{r.registration_email}</span>
                          </Button>
                          {r.registration_status === 'eligible' ? (
                            <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: 'revoke', row: r })}>
                              Revoke access <span className="sr-only">for {r.registration_email}</span>
                            </Button>
                          ) : (
                            <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: 'reinstate', row: r })}>
                              Reinstate <span className="sr-only">{r.registration_email}</span>
                            </Button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </>
          )
        }}
      </LoadGate>
      {dialog?.kind === 'add' || dialog?.kind === 'edit' ? (
        <RegistrantDialog
          row={dialog.kind === 'edit' ? dialog.row : null}
          onClose={() => setDialog(null)}
          onSaved={(row, message) => {
            replace(row)
            setFlash(message)
            setDialog(null)
          }}
          onConflict={() => void state.reload()}
        />
      ) : null}
      {dialog?.kind === 'revoke' || dialog?.kind === 'reinstate' ? (
        <AccessDialog
          row={dialog.row}
          action={dialog.kind}
          onClose={() => setDialog(null)}
          onDone={(message) => {
            setFlash(message)
            setDialog(null)
            void state.reload()
          }}
        />
      ) : null}
    </>
  )
}

function RegistrantDialog({
  row,
  onClose,
  onSaved,
  onConflict,
}: {
  row: RegistrantRow | null
  onClose: () => void
  onSaved: (row: RegistrantRow, message: string) => void
  onConflict: () => void
}) {
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const [email, setEmail] = useState(row?.registration_email ?? '')
  const [name, setName] = useState(row?.full_name ?? '')
  const [error, setError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)

  const save = async () => {
    if (busy) return
    const trimmed = email.trim()
    if (!isEmail(trimmed)) {
      setEmailError('Enter a valid email address, such as name@example.org.')
      return
    }
    setEmailError(undefined)
    setBusy(true)
    setError(null)
    try {
      const saved = row
        ? await api.updateRegistrant(row.id, row.updated_at, trimmed, name.trim() || null)
        : await api.addRegistrant(conference.id, trimmed, name.trim() || null)
      onSaved(saved, row ? 'Registration updated.' : 'Registration added. The person can now verify with this email address.')
    } catch (cause) {
      const classified = classifyAdminError(cause)
      if (classified.kind === 'conflict') onConflict()
      setError(classified.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onClose={() => !busy && onClose()}
      title={row ? 'Edit registration' : 'Add registration'}
      description="Enter the email address exactly as registered. Dots and plus signs are kept as written; only letter case is ignored when matching."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={busy}>
            {row ? 'Save changes' : 'Add registration'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextInput label="Registration email" type="email" required value={email} maxLength={320} error={emailError} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        <TextInput label="Full name" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        <ErrorAlert error={error} />
      </div>
    </Dialog>
  )
}

function AccessDialog({ row, action, onClose, onDone }: { row: RegistrantRow; action: 'revoke' | 'reinstate'; onClose: () => void; onDone: (message: string) => void }) {
  const { api } = useAdminSession()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async () => {
    if (busy) return
    if (action === 'revoke' && !reason) {
      setError('Choose a reason for revoking access.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await api.setRegistrantAccess(row.id, row.updated_at, action, action === 'revoke' ? reason : null)
      onDone(
        action === 'revoke'
          ? `Access revoked for ${row.registration_email}.${result.membership !== 'none' ? ' Their verified attendee access has ended.' : ''}`
          : `Registration reinstated for ${row.registration_email}.${
              result.membership === 'active'
                ? ' Their attendee access is restored.'
                : result.membership === 'revoked'
                  ? ' Their earlier attendee access stays ended; they can verify again with the registered email.'
                  : ''
            }`,
      )
    } catch (cause) {
      setError(classifyAdminError(cause).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <ConfirmDialog
      open
      title={action === 'revoke' ? 'Revoke attendee access?' : 'Reinstate this registration?'}
      description={
        action === 'revoke'
          ? `${row.registration_email} will no longer be able to verify, and any verified attendee access ends immediately. Their profile and agenda are kept.`
          : `${row.registration_email} becomes eligible again.`
      }
      confirmLabel={action === 'revoke' ? 'Revoke access' : 'Reinstate'}
      tone={action === 'revoke' ? 'danger' : 'default'}
      busy={busy}
      error={error}
      onConfirm={() => void run()}
      onCancel={onClose}
    >
      {action === 'revoke' && <Select label="Reason" required value={reason} placeholder="Choose…" options={revokeReasons} onChange={(e) => setReason(e.target.value)} />}
    </ConfirmDialog>
  )
}

/* ---------------------------------------------------------- Import wizard */

const actionLabels: Record<string, string> = {
  new: 'New registrations',
  update: 'Updated details',
  unchanged: 'Unchanged',
  duplicate: 'Duplicate rows',
  invalid: 'Invalid rows',
  excluded: 'Excluded rows',
  review: 'Needs review',
  revoke: 'Proposed revocations',
  reinstate: 'Proposed reinstatements',
  ignored: 'Ignored statuses',
}

const reasonText: Record<string, string> = {
  invalid_email: 'The email address is not valid.',
  duplicate_row: 'Same email as an earlier row in this file.',
  conflicting_rows: 'The file has several rows for this email with different statuses or names.',
  unknown_status: 'The status has no meaning assigned.',
  missing_status: 'The row has no status.',
  name_differs: 'The name differs from the existing registration.',
  positive_in_other_source: 'Another source lists this person as eligible.',
  negative_status: 'The status means the person is not attending.',
  negative_without_registration: 'Not attending, and no existing registration; nothing to do.',
  previously_revoked: 'This registration was revoked earlier.',
  already_revoked: 'Already revoked.',
  ignored_status: 'This status is set to be ignored.',
  numeric_row: 'Excluded by you.',
  excluded: 'Excluded by you.',
}

type Step = 'source' | 'file' | 'mapping' | 'preview' | 'done'

function newKey() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`
}

export function ImportRegistrationsPage() {
  useTitle('Import registrations')
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const sourcesState = useAdminLoad(() => api.listSources(conference.id), [api, conference.id])
  const fileInput = useRef<HTMLInputElement>(null)
  const headingId = useId()

  const [step, setStep] = useState<Step>('source')
  const [sourceId, setSourceId] = useState('')
  const [newSourceName, setNewSourceName] = useState('')
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null)
  const [fileLabel, setFileLabel] = useState<string | null>(null)
  const [sheetName, setSheetName] = useState('')
  const [mapping, setMapping] = useState<ColumnMapping | null>(null)
  const [useRegisteredAt, setUseRegisteredAt] = useState(true)
  const [assumeEligible, setAssumeEligible] = useState(false)
  const [meanings, setMeanings] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<{ response: ImportPreviewResponse; rows: ImportRowInput[]; key: string } | null>(null)
  const [excluded, setExcluded] = useState<Set<number>>(new Set())
  const [approvedRevoke, setApprovedRevoke] = useState<Set<number>>(new Set())
  const [approvedReinstate, setApprovedReinstate] = useState<Set<number>>(new Set())
  const [result, setResult] = useState<ImportCommitResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  // A loaded file, preview or commit in progress: application updates wait.
  useUnsavedWork(busy || (workbook !== null && step !== 'done'))

  const source = sourcesState.data?.find((s) => s.id === sourceId) ?? null
  const sheet = workbook?.sheets.find((s) => s.name === sheetName) ?? null
  const extracted = useMemo(
    () => (sheet && mapping ? extractRows(sheet, mapping, { useRegisteredAt, timeZone: conference.time_zone }) : null),
    [sheet, mapping, useRegisteredAt, conference.time_zone],
  )
  const savedMeanings = (source?.status_mappings ?? {}) as Record<string, string>
  const statusRows = extracted?.statuses.map((s) => ({ ...s, key: statusKey(s.value) })) ?? []
  const unmapped = statusRows.filter((s) => !(meanings[s.key] ?? savedMeanings[s.key]))
  const hasStatus = mapping?.roles.includes('status') ?? false

  const reset = () => {
    setWorkbook(null)
    setFileLabel(null)
    setMapping(null)
    setPreview(null)
    setResult(null)
    setExcluded(new Set())
    setApprovedRevoke(new Set())
    setApprovedReinstate(new Set())
    setMeanings({})
    setError(null)
    if (fileInput.current) fileInput.current.value = ''
  }

  const chooseSource = async () => {
    setError(null)
    if (sourceId) {
      setStep('file')
      return
    }
    const name = newSourceName.trim()
    if (!name) {
      setError('Choose a registration source, or enter a name for a new one.')
      return
    }
    setBusy(true)
    try {
      const created = await api.createSource(conference.id, name, {})
      sourcesState.setData((list) => [...list, created])
      setSourceId(created.id)
      setStep('file')
    } catch (cause) {
      setError(classifyAdminError(cause).message)
    } finally {
      setBusy(false)
    }
  }

  const readFile = async (file: File | undefined) => {
    if (!file) return
    reset()
    if (file.size > IMPORT_LIMITS.fileBytes) {
      setError('The file is larger than 5 MB. Remove unneeded columns or split the file.')
      return
    }
    setBusy(true)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const lower = file.name.toLowerCase()
      const parsed = lower.endsWith('.csv') || lower.endsWith('.txt') ? parseCsv(bytes, file.name) : parseXlsx(bytes)
      if (parsed.sheets.length === 0) throw new ImportFileError('The file has no worksheets.')
      const preferred = parsed.sheets.find((s) => s.name === PREFERRED_SHEET) ?? parsed.sheets.find((s) => s.rows.length > 1) ?? parsed.sheets[0]
      checkRowLimits(preferred)
      setWorkbook(parsed)
      setFileLabel(file.name.slice(0, 200))
      setSheetName(preferred.name)
      setMapping(detectMapping(preferred))
      setStep('mapping')
    } catch (cause) {
      setError(cause instanceof ImportFileError ? cause.message : 'The file could not be read. Save it as .xlsx or .csv and try again.')
    } finally {
      setBusy(false)
    }
  }

  const changeSheet = (name: string) => {
    const next = workbook?.sheets.find((s) => s.name === name)
    if (!next) return
    try {
      checkRowLimits(next)
      setError(null)
    } catch (cause) {
      setError((cause as Error).message)
    }
    setSheetName(name)
    setMapping(detectMapping(next))
  }

  const runPreview = async () => {
    if (!mapping || !extracted || !source || busy) return
    const problems = mappingProblems(mapping)
    if (problems.length) {
      setError(problems.join(' '))
      return
    }
    if (hasStatus && unmapped.length) {
      setError('Choose a meaning for every status value.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      let current: SourceRow = source
      const merged = { ...savedMeanings, ...meanings }
      if (JSON.stringify(merged) !== JSON.stringify(savedMeanings)) {
        const saved = await api.updateSource(source.id, source.updated_at, { status_mappings: merged })
        if (saved.status === 'conflict') {
          await sourcesState.reload()
          throw Object.assign(new Error('conflict'), { hint: 'conflict', code: '40001' })
        }
        current = saved.row
        sourcesState.setData((list) => list.map((s) => (s.id === current.id ? current : s)))
        setMeanings({})
      }
      const options = { assume_eligible: !hasStatus && assumeEligible, use_registered_at: useRegisteredAt }
      const response = await api.previewImport(conference.id, current.id, extracted.rows, options)
      setPreview({ response, rows: extracted.rows, key: newKey() })
      setExcluded(new Set())
      setApprovedRevoke(new Set())
      setApprovedReinstate(new Set())
      setStep('preview')
    } catch (cause) {
      setError(classifyAdminError(cause).message)
    } finally {
      setBusy(false)
    }
  }

  const commit = async () => {
    if (!preview || !source || busy) return
    setBusy(true)
    setError(null)
    try {
      const response = await api.commitImport({
        conferenceId: conference.id,
        sourceId: source.id,
        rows: preview.rows,
        options: { assume_eligible: !hasStatus && assumeEligible, use_registered_at: useRegisteredAt },
        token: preview.response.token,
        idempotencyKey: preview.key,
        fileLabel,
        excludedRows: [...excluded],
        approvedRevocations: [...approvedRevoke].filter((r) => !excluded.has(r)),
        approvedReinstatements: [...approvedReinstate].filter((r) => !excluded.has(r)),
      })
      setResult(response)
      setConfirming(false)
      // The file contents are dropped from memory once imported.
      setWorkbook(null)
      setMapping(null)
      setPreview(null)
      setStep('done')
    } catch (cause) {
      const classified = classifyAdminError(cause)
      setConfirming(false)
      if (classified.kind === 'stale-preview') {
        setError(classified.message)
        setStep('mapping')
      } else setError(classified.message)
    } finally {
      setBusy(false)
    }
  }

  const emailOf = (rowNumber: number) => preview?.rows.find((r) => r.row === rowNumber)?.email ?? ''
  const counts = preview
    ? preview.response.rows.reduce<Record<string, number>>((acc, r) => {
        const action = excluded.has(r.row) ? 'excluded' : r.action
        acc[action] = (acc[action] ?? 0) + 1
        return acc
      }, {})
    : {}
  const attention = preview?.response.rows.filter((r) => ['review', 'invalid', 'duplicate', 'revoke', 'reinstate'].includes(r.action)) ?? []

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-5">
      <PageIntro
        title="Import registrations"
        description="Upload a registration export (.xlsx or .csv). The file is read in this browser; only email, name, status and registration time are sent, and nothing changes until you review and confirm."
      />
      <h2 id={headingId} className="sr-only">
        Import steps
      </h2>
      <ol className="flex flex-wrap gap-2 text-meta" aria-label="Progress">
        {(['source', 'file', 'mapping', 'preview', 'done'] as Step[]).map((s, i) => (
          <li key={s} aria-current={s === step ? 'step' : undefined} className={s === step ? 'font-semibold text-text' : ''}>
            {i + 1}. {{ source: 'Source', file: 'File', mapping: 'Columns and statuses', preview: 'Review', done: 'Done' }[s]}
          </li>
        ))}
      </ol>
      {error && (
        <Alert tone="error" live>
          {error}
        </Alert>
      )}

      {step === 'source' && (
        <LoadGate state={sourcesState} label="registration sources">
          {(sources) => (
            <div className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4">
              <p className="text-body">Each source (such as a registration platform) keeps its own status meanings and history.</p>
              <Select
                label="Registration source"
                value={sourceId}
                placeholder={sources.length ? 'Create a new source' : 'No sources yet'}
                options={sources.map((s) => ({ value: s.id, label: s.name }))}
                onChange={(e) => setSourceId(e.target.value)}
              />
              {!sourceId && <TextInput label="New source name" value={newSourceName} maxLength={100} placeholder="Registration platform" onChange={(e) => setNewSourceName(e.target.value)} />}
              <div>
                <Button onClick={() => void chooseSource()} loading={busy}>
                  Continue
                </Button>
              </div>
            </div>
          )}
        </LoadGate>
      )}

      {step === 'file' && (
        <div className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4">
          <p className="text-body">
            Source: <strong>{source?.name}</strong>
          </p>
          <p className="text-meta">Up to 5 MB and {IMPORT_LIMITS.dataRows.toLocaleString('en-US')} rows. Password-protected and older .xls files are not supported. Formulas are not calculated.</p>
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="sr-only"
            aria-label="Choose registration file"
            onChange={(e) => void readFile(e.target.files?.[0])}
          />
          <div className="flex flex-wrap gap-2">
            <Button icon={<FileUp aria-hidden="true" size={18} />} loading={busy} onClick={() => fileInput.current?.click()}>
              Choose file
            </Button>
            <Button variant="secondary" onClick={() => setStep('source')}>
              Back
            </Button>
          </div>
        </div>
      )}

      {step === 'mapping' && workbook && sheet && mapping && extracted && (
        <div className="flex flex-col gap-4">
          {workbook.hadFormulas && <Alert tone="warning">This file contains formulas. Their saved results were used; nothing was recalculated.</Alert>}
          <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
            <h3 className="text-section-heading">File</h3>
            <p className="text-body break-all">
              {fileLabel} · {extracted.rows.length.toLocaleString('en-US')} data rows
            </p>
            {workbook.sheets.length > 1 && (
              <Select label="Worksheet" value={sheetName} options={workbook.sheets.map((s) => ({ value: s.name, label: s.name }))} onChange={(e) => changeSheet(e.target.value)} />
            )}
          </div>
          <fieldset className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
            <legend className="px-1 text-section-heading">Columns</legend>
            <p className="text-meta">Headings found in row {mapping.headerRow}. Columns you ignore (such as phone numbers) never leave this browser.</p>
            {mapping.headings.map((heading, index) => (
              <Select
                key={index}
                label={heading || `Column ${index + 1} (no heading)`}
                value={mapping.roles[index]}
                options={(Object.keys(columnRoleLabels) as ColumnRole[]).map((role) => ({ value: role, label: columnRoleLabels[role] }))}
                onChange={(e) => setMapping({ ...mapping, roles: mapping.roles.map((r, i) => (i === index ? (e.target.value as ColumnRole) : r)) })}
              />
            ))}
            {mapping.roles.includes('registered_at') && (
              <Checkbox
                label="Record registration times"
                description={`Interpreted in ${conference.time_zone}.${extracted.unreadableTimes ? ` ${extracted.unreadableTimes} value(s) could not be read and will be left out.` : ''}`}
                checked={useRegisteredAt}
                onChange={(e) => setUseRegisteredAt(e.target.checked)}
              />
            )}
          </fieldset>
          <fieldset className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
            <legend className="px-1 text-section-heading">Status meanings</legend>
            {hasStatus ? (
              statusRows.length === 0 ? (
                <p className="text-meta">The status column is empty.</p>
              ) : (
                <>
                  <p className="text-meta">Saved for {source?.name}, so future imports use the same meanings. Unknown statuses are never treated as eligible.</p>
                  {statusRows.map((s) => (
                    <Select
                      key={s.key}
                      label={`"${s.value}" (${s.count} rows)`}
                      required
                      value={meanings[s.key] ?? savedMeanings[s.key] ?? ''}
                      placeholder="Choose…"
                      options={meaningOptions}
                      onChange={(e) => setMeanings((m) => ({ ...m, [s.key]: e.target.value }))}
                    />
                  ))}
                </>
              )
            ) : (
              <Checkbox
                label="Everyone in this file is registered and eligible"
                description="Without a status column, rows go to review unless you confirm this. Nobody is revoked for missing from a file."
                checked={assumeEligible}
                onChange={(e) => setAssumeEligible(e.target.checked)}
              />
            )}
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void runPreview()} loading={busy}>
              Preview changes
            </Button>
            <Button variant="secondary" onClick={() => { reset(); setStep('file') }}>
              Choose another file
            </Button>
          </div>
        </div>
      )}

      {step === 'preview' && preview && (
        <div className="flex flex-col gap-4">
          <section aria-labelledby="import-summary" className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
            <h3 id="import-summary" className="text-section-heading">
              Summary
            </h3>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Object.entries(actionLabels).map(([action, label]) => (
                <div key={action} className="flex flex-col">
                  <dt className="text-meta">{label}</dt>
                  <dd className="text-section-heading">{counts[action] ?? 0}</dd>
                </div>
              ))}
            </dl>
            <p className="text-meta">
              Revocations and reinstatements happen only for rows you approve below. People missing from this file are never revoked automatically.
            </p>
          </section>
          {attention.length > 0 && (
            <section aria-labelledby="import-attention" className="flex flex-col gap-2">
              <h3 id="import-attention" className="text-section-heading">
                Rows to review ({attention.length})
              </h3>
              <ul className="flex flex-col gap-2">
                {attention.slice(0, 300).map((r) => (
                  <li key={r.row} className="flex flex-col gap-2 rounded-card border border-border bg-surface p-3">
                    <p className="text-label">
                      Row {r.row}: <span className="break-all font-semibold">{emailOf(r.row) || '(no email)'}</span> <Badge tone={r.action === 'revoke' ? 'error' : r.action === 'reinstate' ? 'info' : 'warning'}>{actionLabels[r.action]}</Badge>
                    </p>
                    {r.reason && <p className="text-meta">{reasonText[r.reason] ?? r.reason}</p>}
                    <div className="flex flex-wrap gap-4">
                      {r.action === 'revoke' && (
                        <Checkbox
                          label="Approve revocation"
                          checked={approvedRevoke.has(r.row)}
                          disabled={excluded.has(r.row)}
                          onChange={(e) => setApprovedRevoke((set) => toggle(set, r.row, e.target.checked))}
                        />
                      )}
                      {r.action === 'reinstate' && (
                        <Checkbox
                          label="Approve reinstatement"
                          checked={approvedReinstate.has(r.row)}
                          disabled={excluded.has(r.row)}
                          onChange={(e) => setApprovedReinstate((set) => toggle(set, r.row, e.target.checked))}
                        />
                      )}
                      <Checkbox label="Exclude this row" checked={excluded.has(r.row)} onChange={(e) => setExcluded((set) => toggle(set, r.row, e.target.checked))} />
                    </div>
                  </li>
                ))}
              </ul>
              {attention.length > 300 && <p className="text-meta">Showing the first 300 rows that need attention.</p>}
            </section>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setConfirming(true)}>Import</Button>
            <Button variant="secondary" onClick={() => setStep('mapping')}>
              Back
            </Button>
          </div>
        </div>
      )}

      {step === 'done' && result && (
        <div className="flex flex-col gap-3 rounded-card border border-success-border bg-success-bg p-4">
          <h3 className="text-section-heading">{result.replayed ? 'This import was already completed' : 'Import complete'}</h3>
          <p className="text-body">
            {result.rows_read.toLocaleString('en-US')} rows read · {result.counts.new ?? 0} new · {result.counts.updated ?? 0} updated · {result.counts.revoked ?? 0} revoked ·{' '}
            {result.counts.reinstated ?? 0} reinstated · {result.counts.review ?? 0} left for review
          </p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink to={adminPath(conference.slug, 'attendees')}>View attendees</ButtonLink>
            <ButtonLink to={adminPath(conference.slug, 'importHistory')} variant="secondary">
              Import history
            </ButtonLink>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirming}
        title="Import these registrations?"
        description={`${counts.new ?? 0} new, ${counts.update ?? 0} updated, ${[...approvedRevoke].filter((r) => !excluded.has(r)).length} approved revocation(s) and ${[...approvedReinstate].filter((r) => !excluded.has(r)).length} approved reinstatement(s). Rows needing review are not changed.`}
        confirmLabel="Import"
        busy={busy}
        error={null}
        onConfirm={() => void commit()}
        onCancel={() => setConfirming(false)}
      />
    </section>
  )
}

function toggle(set: Set<number>, value: number, on: boolean) {
  const next = new Set(set)
  if (on) next.add(value)
  else next.delete(value)
  return next
}

/* --------------------------------------------------------- Import history */

export function ImportHistoryPage() {
  useTitle('Import history')
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const state = useAdminLoad(async () => {
    const [batches, sources] = await Promise.all([api.listBatches(conference.id), api.listSources(conference.id)])
    return { batches, sources }
  }, [api, conference.id])
  const [flash, setFlash] = useFlash()
  return (
    <>
      <PageIntro
        title="Import history"
        description="Past imports with their counts. File contents are not stored."
        action={<ButtonLink to={adminPath(conference.slug, 'importRegistrations')}>Import registrations</ButtonLink>}
      />
      <Flash message={flash} />
      <LoadGate state={state} label="import history">
        {({ batches, sources }) => (
          <>
            {batches.length === 0 ? (
              <EmptyState title="No imports yet" />
            ) : (
              <ul className="flex flex-col gap-2" aria-label="Imports">
                {batches.map((b: BatchRow) => {
                  const counts = (b.counts ?? {}) as Record<string, number>
                  return (
                    <li key={b.id} className="flex flex-col gap-1 rounded-card border border-border bg-surface p-3">
                      <p className="text-label font-semibold">
                        {formatDateTime(b.completed_at, conference.time_zone)} · {sources.find((s) => s.id === b.source_id)?.name ?? 'Source'}
                      </p>
                      {b.file_label && <p className="text-meta break-all">{b.file_label}</p>}
                      <p className="text-meta">
                        {b.rows_read} rows · {Object.entries(counts)
                          .filter(([, v]) => v > 0)
                          .map(([k, v]) => `${v} ${k.replace(/_/g, ' ')}`)
                          .join(' · ') || 'no changes'}
                      </p>
                    </li>
                  )
                })}
              </ul>
            )}
            <section aria-labelledby="sources-heading" className="flex flex-col gap-2">
              <h2 id="sources-heading" className="text-section-heading">
                Registration sources
              </h2>
              {sources.length === 0 ? (
                <p className="text-meta">No sources yet. One is created during your first import.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {sources.map((s) => (
                    <SourceItem key={s.id} source={s} onSaved={(row) => { state.setData((d) => ({ ...d, sources: d.sources.map((x) => (x.id === row.id ? row : x)) })); setFlash('Source saved.') }} onConflict={() => void state.reload()} />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </LoadGate>
    </>
  )
}

function SourceItem({ source, onSaved, onConflict }: { source: SourceRow; onSaved: (row: SourceRow) => void; onConflict: () => void }) {
  const { api } = useAdminSession()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(source.name)
  const [mappings, setMappings] = useState<Record<string, string>>((source.status_mappings ?? {}) as Record<string, string>)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async () => {
    if (busy || !name.trim()) return
    setBusy(true)
    setError(null)
    try {
      const result = await api.updateSource(source.id, source.updated_at, { name: name.trim(), status_mappings: mappings })
      if (result.status === 'conflict') {
        onConflict()
        setError(classifyAdminError({ hint: 'conflict' }).message)
        return
      }
      onSaved(result.row)
      setEditing(false)
    } catch (cause) {
      setError(classifyAdminError(cause).message)
    } finally {
      setBusy(false)
    }
  }
  const entries = Object.entries(mappings)
  return (
    <li className="flex flex-col gap-2 rounded-card border border-border bg-surface p-3">
      {editing ? (
        <>
          <TextInput label="Source name" required value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
          {entries.map(([status, meaning]) => (
            <Select key={status} label={`Status "${status}"`} value={meaning} options={meaningOptions} onChange={(e) => setMappings((m) => ({ ...m, [status]: e.target.value }))} />
          ))}
          <ErrorAlert error={error} />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void save()} loading={busy}>
              Save
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setEditing(false)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-label font-semibold">{source.name}</p>
          <p className="text-meta">
            {entries.length ? entries.map(([status, meaning]) => `${status}: ${meaningOptions.find((m) => m.value === meaning)?.label ?? meaning}`).join(' · ') : 'No status meanings saved yet.'}
          </p>
          <div>
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
              Edit <span className="sr-only">{source.name}</span>
            </Button>
          </div>
        </>
      )}
    </li>
  )
}
