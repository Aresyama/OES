import { ArrowDown, ArrowUp, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useFlash } from '../../admin/useFlash'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import type { ProgramData, SessionRow, SpeakerRow } from '../../admin/api'
import { ConfirmDialog, ErrorAlert, Flash, LoadGate, PageIntro, PublicationBadge, UnsavedChangesGuard } from '../../admin/components/common'
import { useAdminConference, useAdminLoad, useAdminSession } from '../../admin/context'
import { classifyAdminError, CONFLICT_MESSAGE } from '../../admin/errors'
import { adminPath, sessionEditorPath } from '../../admin/paths'
import { findScheduleConflicts, locationLabel, scheduleChange, scheduleChangeAnnouncement, sessionWhen, speakerName } from '../../admin/schedule'
import { offsetLabel, resolveLocalTime, toLocalParts } from '../../admin/zonedTime'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Checkbox'
import { SearchInput } from '../../components/ui/SearchInput'
import { Select } from '../../components/ui/Select'
import { EmptyState } from '../../components/ui/States'
import { TextArea } from '../../components/ui/TextArea'
import { TextInput } from '../../components/ui/TextInput'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

const scheduleStatusLabels: Record<string, string> = { scheduled: 'Scheduled', rescheduled: 'Rescheduled', canceled: 'Canceled' }

function ScheduleStatusBadge({ status }: { status: string }) {
  if (status === 'scheduled') return null
  return <Badge tone={status === 'canceled' ? 'error' : 'warning'}>{scheduleStatusLabels[status] ?? status}</Badge>
}

type RowAction = { session: SessionRow; action: 'publish' | 'unpublish' | 'cancel' | 'restore' | 'delete' }

export function ScheduleAdminPage() {
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  useDocumentTitle('Schedule', `${conference.short_name} administration`)
  const state = useAdminLoad(() => api.loadProgram(conference.id), [api, conference.id])
  const [filters, setFilters] = useState(noFilters)
  const setFilter = (key: keyof ScheduleFilters, value: string) => setFilters((f) => ({ ...f, [key]: value }))
  const [pending, setPending] = useState<RowAction | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useFlash()
  const [announce, setAnnounce] = useState<{ title: string; message: string } | null>(null)

  const run = async () => {
    if (!pending || busy || !state.data) return
    const { session, action } = pending
    setBusy(true)
    setError(null)
    try {
      if (action === 'delete') {
        await api.deleteRow('sessions', session.id)
        state.setData((p) => ({ ...p, sessions: p.sessions.filter((s) => s.id !== session.id), links: p.links.filter((l) => l.session_id !== session.id) }))
        setFlash('Session deleted.')
      } else {
        const values =
          action === 'publish'
            ? { status: 'published' }
            : action === 'unpublish'
              ? { status: 'draft' }
              : action === 'cancel'
                ? { schedule_status: 'canceled' }
                : { schedule_status: 'scheduled' }
        const result = await api.updateSessionStatus(session.id, session.updated_at, values)
        if (result.status === 'conflict') {
          await state.reload()
          setError(CONFLICT_MESSAGE)
          return
        }
        const row = result.row
        state.setData((p) => ({ ...p, sessions: p.sessions.map((s) => (s.id === row.id ? row : s)) }))
        const change = scheduleChange(session, row)
        if (change) setAnnounce(scheduleChangeAnnouncement(change, row, state.data, conference.time_zone))
        setFlash(
          action === 'publish' ? 'Session published.' : action === 'unpublish' ? 'Session moved to draft.' : action === 'cancel' ? 'Session canceled.' : 'Session restored.',
        )
      }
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
        title="Schedule"
        description={`All times are shown in the conference time zone (${conference.time_zone}).`}
        action={
          <ButtonLink to={sessionEditorPath(conference.slug, 'new')} icon={<Plus aria-hidden="true" size={18} />}>
            Add session
          </ButtonLink>
        }
      />
      <Flash message={flash} />
      {announce && <AnnouncementOffer draft={announce} onDone={(message) => { setAnnounce(null); if (message) setFlash(message) }} />}
      <LoadGate state={state} label="schedule">
        {(program) => {
          const sessions = filterSessions(program, filters)
          const filtered = JSON.stringify(filters) !== JSON.stringify(noFilters)
          return (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <SearchInput label="Search sessions" hideLabel={false} value={filters.query} onChange={(e) => setFilter('query', e.target.value)} />
                <Select
                  label="Day"
                  value={filters.day}
                  onChange={(e) => setFilter('day', e.target.value)}
                  placeholder="All days"
                  options={program.days.map((d) => ({ value: d.id, label: `Day ${d.day_number}` }))}
                />
                <Select
                  label="Type"
                  value={filters.type}
                  onChange={(e) => setFilter('type', e.target.value)}
                  placeholder="All types"
                  options={program.types.map((t) => ({ value: t.id, label: t.name }))}
                />
                <Select
                  label="Track"
                  value={filters.track}
                  onChange={(e) => setFilter('track', e.target.value)}
                  placeholder="All tracks"
                  options={program.tracks.map((t) => ({ value: t.id, label: t.name }))}
                />
                <Select
                  label="Location"
                  value={filters.location}
                  onChange={(e) => setFilter('location', e.target.value)}
                  placeholder="All locations"
                  options={[
                    { value: 'none', label: 'No room' },
                    ...program.rooms.map((r) => ({ value: r.id, label: locationLabel(r.id, program.rooms, program.venues) ?? r.name })),
                  ]}
                />
                <Select
                  label="Publication"
                  value={filters.publication}
                  onChange={(e) => setFilter('publication', e.target.value)}
                  placeholder="Draft and published"
                  options={[
                    { value: 'draft', label: 'Draft' },
                    { value: 'published', label: 'Published' },
                  ]}
                />
                <Select
                  label="Schedule status"
                  value={filters.schedule}
                  onChange={(e) => setFilter('schedule', e.target.value)}
                  placeholder="Any schedule status"
                  options={[
                    { value: 'scheduled', label: 'Scheduled' },
                    { value: 'rescheduled', label: 'Rescheduled' },
                    { value: 'canceled', label: 'Canceled' },
                  ]}
                />
                <div className="flex items-end">
                  <Button variant="secondary" onClick={() => setFilters(noFilters)} disabled={!filtered}>
                    Clear filters
                  </Button>
                </div>
              </div>
              <p role="status" className="text-meta">
                {sessions.length} of {program.sessions.length} sessions
              </p>
              {sessions.length === 0 ? (
                <EmptyState title="No sessions found" description={program.sessions.length ? 'Change the filters to see more sessions.' : 'Add the first session.'} />
              ) : (
                <ul className="flex flex-col gap-2" aria-label="Sessions">
                  {sessions.map((s) => (
                    <SessionListItem key={s.id} session={s} program={program} timeZone={conference.time_zone} onAction={(action) => { setError(null); setPending({ session: s, action }) }} slug={conference.slug} />
                  ))}
                </ul>
              )}
            </>
          )
        }}
      </LoadGate>
      <ConfirmDialog
        open={pending !== null}
        title={pending ? actionTitles[pending.action] : ''}
        description={pending ? `${pending.session.title}. ${actionDescriptions[pending.action]}` : ''}
        confirmLabel={pending ? actionLabels[pending.action] : ''}
        tone={pending?.action === 'delete' || pending?.action === 'cancel' ? 'danger' : 'default'}
        busy={busy}
        error={error}
        onConfirm={() => void run()}
        onCancel={() => setPending(null)}
      />
    </>
  )
}

const actionTitles: Record<RowAction['action'], string> = {
  publish: 'Publish this session?',
  unpublish: 'Unpublish this session?',
  cancel: 'Cancel this session?',
  restore: 'Restore this session?',
  delete: 'Delete this session?',
}
const actionLabels: Record<RowAction['action'], string> = {
  publish: 'Publish',
  unpublish: 'Unpublish',
  cancel: 'Cancel session',
  restore: 'Restore',
  delete: 'Delete',
}
const actionDescriptions: Record<RowAction['action'], string> = {
  publish: 'It will appear in the attendee schedule. Its day, type, track, room and speakers must also be published to be shown.',
  unpublish: 'It will be hidden from the attendee schedule. Attendees who saved it will no longer see it.',
  cancel: 'It stays visible with a Canceled label, and attendees who saved it keep it in their agenda. You can offer an announcement afterward.',
  restore: 'It will be shown as scheduled again.',
  delete: 'It will be permanently deleted. Sessions that were ever published, or that attendees saved, cannot be deleted; cancel them instead.',
}

function SessionListItem({
  session,
  program,
  timeZone,
  slug,
  onAction,
}: {
  session: SessionRow
  program: ProgramData
  timeZone: string
  slug: string
  onAction: (action: RowAction['action']) => void
}) {
  const where = locationLabel(session.room_id, program.rooms, program.venues)
  const speakers = program.links
    .filter((l) => l.session_id === session.id)
    .map((l) => program.speakers.find((s) => s.id === l.speaker_id))
    .filter((s): s is SpeakerRow => Boolean(s))
  return (
    <li className="flex flex-col gap-3 rounded-card border border-border bg-surface p-3 md:flex-row md:items-center md:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <Link to={sessionEditorPath(slug, session.id)} className="min-h-11 content-center text-card-heading break-words underline-offset-4 hover:underline">
          {session.title}
        </Link>
        <p className="text-meta">
          {sessionWhen(session, timeZone)}
          {where ? ` · ${where}` : ' · No room'}
        </p>
        {speakers.length > 0 && <p className="text-meta">{speakers.map(speakerName).join(', ')}</p>}
        <div className="flex flex-wrap gap-2">
          <PublicationBadge status={session.status} />
          <ScheduleStatusBadge status={session.schedule_status} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <ButtonLink to={sessionEditorPath(slug, session.id)} variant="secondary" size="sm">
          Edit <span className="sr-only">{session.title}</span>
        </ButtonLink>
        <ButtonLink to={`${sessionEditorPath(slug, 'new')}?from=${session.id}`} variant="ghost" size="sm">
          Duplicate <span className="sr-only">{session.title}</span>
        </ButtonLink>
        <Button variant="secondary" size="sm" onClick={() => onAction(session.status === 'published' ? 'unpublish' : 'publish')}>
          {session.status === 'published' ? 'Unpublish' : 'Publish'}
          {' '}<span className="sr-only">{session.title}</span>
        </Button>
        <Button variant="ghost" size="sm" onClick={() => onAction(session.schedule_status === 'canceled' ? 'restore' : 'cancel')}>
          {session.schedule_status === 'canceled' ? 'Restore' : 'Cancel'}
          {' '}<span className="sr-only">{session.title}</span>
        </Button>
        <Button variant="ghost" size="sm" icon={<Trash2 aria-hidden="true" size={16} />} onClick={() => onAction('delete')}>
          Delete <span className="sr-only">{session.title}</span>
        </Button>
      </div>
    </li>
  )
}

interface ScheduleFilters {
  query: string
  day: string
  type: string
  track: string
  location: string
  publication: string
  schedule: string
}

const noFilters: ScheduleFilters = { query: '', day: '', type: '', track: '', location: '', publication: '', schedule: '' }

function filterSessions(program: ProgramData, f: ScheduleFilters) {
  const q = f.query.trim().toLowerCase()
  return program.sessions.filter(
    (s) =>
      (!f.day || s.day_id === f.day) &&
      (!f.type || s.type_id === f.type) &&
      (!f.track || s.track_id === f.track) &&
      (!f.location || (f.location === 'none' ? !s.room_id : s.room_id === f.location)) &&
      (!f.publication || (f.publication === 'published' ? s.status === 'published' : s.status !== 'published')) &&
      (!f.schedule || s.schedule_status === f.schedule) &&
      (!q || s.title.toLowerCase().includes(q)),
  )
}

/** Offers an editable draft announcement after a confirmed change to a published session. */
function AnnouncementOffer({ draft, onDone }: { draft: { title: string; message: string }; onDone: (message: string | null) => void }) {
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const [title, setTitle] = useState(draft.title)
  const [message, setMessage] = useState(draft.message)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const create = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await api.insertRow('announcements', { conference_id: conference.id, title: title.trim(), message: message.trim(), priority: 'update', status: 'draft' })
      onDone('Draft announcement created. Attendees will not see it until you publish it: open Announcements and choose Publish next to it.')
    } catch (cause) {
      setError(classifyAdminError(cause).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-labelledby="announce-offer" className="flex flex-col gap-3 rounded-card border border-info-border bg-info-bg p-4">
      <h2 id="announce-offer" className="text-section-heading">
        Let attendees know?
      </h2>
      <p className="text-body">This published session changed. You can create a draft announcement. It stays hidden from attendees until you publish it under Announcements.</p>
      <TextInput label="Announcement title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
      <TextArea label="Announcement message" value={message} maxLength={5000} rows={4} onChange={(e) => setMessage(e.target.value)} />
      <ErrorAlert error={error} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void create()} loading={busy} disabled={!title.trim() || !message.trim()}>
          Create draft announcement
        </Button>
        <Button variant="secondary" onClick={() => onDone(null)} disabled={busy}>
          No announcement
        </Button>
      </div>
    </section>
  )
}

/* --------------------------------------------------------- Session editor */

interface SessionForm {
  title: string
  short_description: string
  description: string
  day_id: string
  start: string
  end: string
  type_id: string
  track_id: string
  room_id: string
  notice: string
  featured: boolean
  display_order: string
  schedule_status: string
  speakers: Array<{ speaker_id: string; optional_role: string }>
}

function formFromSession(session: SessionRow | null, program: ProgramData, timeZone: string, copy = false): SessionForm {
  const links = session ? program.links.filter((l) => l.session_id === session.id).sort((a, b) => a.display_order - b.display_order) : []
  return {
    title: session ? (copy ? `Copy of ${session.title}` : session.title) : '',
    short_description: session?.short_description ?? '',
    description: session?.description ?? '',
    day_id: session?.day_id ?? program.days[0]?.id ?? '',
    start: session ? toLocalParts(session.start_at, timeZone).time : '09:00',
    end: session ? toLocalParts(session.end_at, timeZone).time : '10:00',
    type_id: session?.type_id ?? '',
    track_id: session?.track_id ?? '',
    room_id: session?.room_id ?? '',
    notice: session?.notice ?? '',
    featured: session?.featured ?? false,
    display_order: String(session?.display_order ?? 0),
    schedule_status: session && !copy ? session.schedule_status : 'scheduled',
    speakers: links.map((l) => ({ speaker_id: l.speaker_id, optional_role: l.optional_role ?? '' })),
  }
}

type Resolved = { iso: string } | { ambiguous: [Date, Date] } | { error: string }

function resolve(date: string | undefined, time: string, tz: string): Resolved {
  if (!date) return { error: 'Choose a day.' }
  const r = resolveLocalTime(date, time, tz)
  if (r.status === 'ok') return { iso: r.instant.toISOString() }
  if (r.status === 'ambiguous') return { ambiguous: r.instants }
  if (r.status === 'nonexistent') return { error: `${time} does not exist on this day because clocks move forward. Choose another time.` }
  return { error: 'Enter a time such as 09:30.' }
}

export function SessionEditorPage() {
  const { sessionId = 'new' } = useParams()
  const [searchParams] = useSearchParams()
  const from = sessionId === 'new' ? searchParams.get('from') : null
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  useDocumentTitle(sessionId === 'new' ? 'New session' : 'Edit session', `${conference.short_name} administration`)
  const state = useAdminLoad(() => api.loadProgram(conference.id), [api, conference.id])
  return (
    <LoadGate state={state} label="session">
      {(program) => {
        const session = sessionId === 'new' ? null : (program.sessions.find((s) => s.id === sessionId) ?? null)
        if (sessionId !== 'new' && !session) {
          return <EmptyState title="Session not found" description="It may have been deleted by another organizer." action={<ButtonLink to={adminPath(conference.slug, 'schedule')}>Back to schedule</ButtonLink>} />
        }
        return (
          <SessionEditor
            key={session ? `${session.id}:${session.updated_at}` : `new:${from ?? ''}`}
            session={session}
            copyOf={session ? null : (program.sessions.find((s) => s.id === from) ?? null)}
            program={program}
            reload={state.reload}
            onProgram={(update) => state.setData(update)}
          />
        )
      }}
    </LoadGate>
  )
}

function SessionEditor({
  session,
  copyOf,
  program,
  reload,
  onProgram,
}: {
  session: SessionRow | null
  copyOf: SessionRow | null
  program: ProgramData
  reload: () => Promise<void>
  onProgram: (update: (p: ProgramData) => ProgramData) => void
}) {
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const navigate = useNavigate()
  const tz = conference.time_zone
  const initial = useMemo(() => (copyOf ? formFromSession(copyOf, program, tz, true) : formFromSession(session, program, tz)), [session, copyOf, program, tz])
  const [form, setForm] = useState<SessionForm>(initial)
  const [startChoice, setStartChoice] = useState<0 | 1 | null>(null)
  const [endChoice, setEndChoice] = useState<0 | 1 | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [acceptConflicts, setAcceptConflicts] = useState(false)
  const [saved, setSaved] = useState<{ row: SessionRow; announcement: { title: string; message: string } | null } | null>(null)
  const [newSpeaker, setNewSpeaker] = useState({ first: '', last: '' })
  const [speakerBusy, setSpeakerBusy] = useState(false)
  const [speakerError, setSpeakerError] = useState<string | null>(null)
  const [addSpeakerId, setAddSpeakerId] = useState('')

  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const set = <K extends keyof SessionForm>(key: K, value: SessionForm[K]) => setForm((f) => ({ ...f, [key]: value }))
  const dayDate = program.days.find((d) => d.id === form.day_id)?.date
  const start = resolve(dayDate, form.start, tz)
  const end = resolve(dayDate, form.end, tz)
  const pick = (r: Resolved, choice: 0 | 1 | null) => ('iso' in r ? r.iso : 'ambiguous' in r && choice !== null ? r.ambiguous[choice].toISOString() : null)
  const startIso = pick(start, startChoice)
  const endIso = pick(end, endChoice)

  const conflicts =
    startIso && endIso && startIso < endIso
      ? findScheduleConflicts(
          { id: session?.id ?? null, start_at: startIso, end_at: endIso, room_id: form.room_id || null, schedule_status: form.schedule_status, speakerIds: form.speakers.map((s) => s.speaker_id) },
          program,
        )
      : []

  const roomOptions = program.rooms.map((r) => ({ value: r.id, label: `${locationLabel(r.id, program.rooms, program.venues)}${r.status !== 'published' ? ' (draft)' : ''}` }))
  const draftLabel = (status: string) => (status !== 'published' ? ' (draft)' : '')
  const availableSpeakers = program.speakers.filter((s) => !form.speakers.some((x) => x.speaker_id === s.id))

  const validate = () => {
    const e: Record<string, string> = {}
    if (!form.title.trim()) e.title = 'This field is required.'
    if (!form.day_id) e.day_id = 'Choose a day. Add days under Days, types and tracks.'
    if (!form.type_id) e.type_id = 'Choose a session type.'
    if ('error' in start) e.start = start.error
    else if (!startIso) e.start = 'This time happens twice on this day. Choose which one.'
    if ('error' in end) e.end = end.error
    else if (!endIso) e.end = 'This time happens twice on this day. Choose which one.'
    if (startIso && endIso && endIso <= startIso) e.end = 'The end time must be after the start time.'
    if (!/^\d+$/.test(form.display_order)) e.display_order = 'Enter a whole number.'
    if (form.speakers.some((s) => s.optional_role.length > 100)) e.speakers = 'Speaker roles can be at most 100 characters.'
    return e
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const found = validate()
    setErrors(found)
    if (Object.keys(found).length) {
      setFailure('Some fields need attention. Check the messages next to the fields.')
      return
    }
    if (conflicts.length && !acceptConflicts) {
      setFailure('Review the scheduling conflicts and confirm that you want to save anyway.')
      return
    }
    setBusy(true)
    setFailure(null)
    try {
      const row = await api.saveSession({
        conferenceId: conference.id,
        sessionId: session?.id ?? null,
        expectedUpdatedAt: session?.updated_at ?? null,
        session: {
          title: form.title.trim(),
          short_description: form.short_description.trim() || null,
          description: form.description.trim() || null,
          day_id: form.day_id,
          start_at: startIso,
          end_at: endIso,
          type_id: form.type_id,
          track_id: form.track_id || null,
          room_id: form.room_id || null,
          notice: form.notice.trim() || null,
          featured: form.featured,
          display_order: Number(form.display_order),
          schedule_status: form.schedule_status,
        },
        speakers: form.speakers.map((s) => ({ speaker_id: s.speaker_id, optional_role: s.optional_role.trim() || null })),
      })
      const change = session ? scheduleChange(session, row) : null
      setSaved({ row, announcement: change ? scheduleChangeAnnouncement(change, row, program, tz) : null })
      if (!change) {
        await navigate(adminPath(conference.slug, 'schedule'), { replace: !session })
      }
    } catch (cause) {
      const error = classifyAdminError(cause)
      if (error.kind === 'conflict') {
        setFailure(`${CONFLICT_MESSAGE} Your changes are still in this form; the latest version has been loaded behind it.`)
        // Refresh program data without discarding the form.
        void api.loadProgram(conference.id).then((latest) => onProgram(() => latest)).catch(() => undefined)
      } else setFailure(error.message)
    } finally {
      setBusy(false)
    }
  }

  const createSpeaker = async () => {
    if (speakerBusy || !newSpeaker.first.trim()) return
    setSpeakerBusy(true)
    setSpeakerError(null)
    try {
      const row = await api.insertRow<SpeakerRow>('speakers', {
        conference_id: conference.id,
        first_name: newSpeaker.first.trim(),
        last_name: newSpeaker.last.trim(),
      })
      onProgram((p) => ({ ...p, speakers: [...p.speakers, row] }))
      setForm((f) => ({ ...f, speakers: [...f.speakers, { speaker_id: row.id, optional_role: '' }] }))
      setNewSpeaker({ first: '', last: '' })
    } catch (cause) {
      setSpeakerError(classifyAdminError(cause).message)
    } finally {
      setSpeakerBusy(false)
    }
  }

  const move = (index: number, delta: number) =>
    setForm((f) => {
      const list = [...f.speakers]
      const target = index + delta
      if (target < 0 || target >= list.length) return f
      ;[list[index], list[target]] = [list[target], list[index]]
      return { ...f, speakers: list }
    })

  if (saved?.announcement) {
    return (
      <>
        <PageIntro title="Session saved" description={saved.row.title} />
        <AnnouncementOffer draft={saved.announcement} onDone={() => void navigate(adminPath(conference.slug, 'schedule'))} />
      </>
    )
  }

  const ambiguity = (r: Resolved, choice: 0 | 1 | null, setChoice: (c: 0 | 1) => void, label: string) =>
    'ambiguous' in r ? (
      <Select
        label={`Which ${label}?`}
        required
        value={choice === null ? '' : String(choice)}
        placeholder="Choose…"
        hint="This time happens twice on this day because daylight saving time ends."
        onChange={(e) => setChoice(Number(e.target.value) as 0 | 1)}
        options={r.ambiguous.map((d, i) => ({ value: String(i), label: `${i === 0 ? 'First' : 'Second'} occurrence (${offsetLabel(d, tz)})` }))}
      />
    ) : null

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-5">
      <UnsavedChangesGuard when={dirty && !busy && !saved} />
      <PageIntro
        title={session ? 'Edit session' : 'New session'}
        description={
          <>
            {session && (
              <span className="mr-2 inline-flex gap-2">
                <PublicationBadge status={session.status} />
                <ScheduleStatusBadge status={session.schedule_status} />
              </span>
            )}
            Times use {tz}. Fields marked <span className="text-error">*</span> are required.
          </>
        }
      />
      {session?.status === 'published' && (
        <Alert tone="info">This session is published. Changes are visible to attendees as soon as you save.</Alert>
      )}
      <section aria-labelledby="session-details" className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4">
        <h2 id="session-details" className="text-section-heading">
          Details
        </h2>
        <TextInput label="Title" required value={form.title} maxLength={300} error={errors.title} onChange={(e) => set('title', e.target.value)} />
        <TextArea label="Short description" value={form.short_description} maxLength={500} rows={2} onChange={(e) => set('short_description', e.target.value)} />
        <TextArea label="Description" value={form.description} maxLength={10000} rows={6} hint="Plain text. Line breaks are kept." onChange={(e) => set('description', e.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Session type"
            required
            value={form.type_id}
            error={errors.type_id}
            placeholder="Choose…"
            options={program.types.map((t) => ({ value: t.id, label: t.name + draftLabel(t.status) }))}
            onChange={(e) => set('type_id', e.target.value)}
          />
          <Select
            label="Track"
            value={form.track_id}
            placeholder="None"
            options={program.tracks.map((t) => ({ value: t.id, label: t.name + draftLabel(t.status) }))}
            onChange={(e) => set('track_id', e.target.value)}
          />
        </div>
        <TextInput label="Notice" value={form.notice} maxLength={500} hint="Short note shown on the session, such as Registration required." onChange={(e) => set('notice', e.target.value)} />
        <Checkbox label="Featured session" checked={form.featured} onChange={(e) => set('featured', e.target.checked)} />
      </section>

      <section aria-labelledby="session-when" className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4">
        <h2 id="session-when" className="text-section-heading">
          Time and place
        </h2>
        <Select
          label="Day"
          required
          value={form.day_id}
          error={errors.day_id}
          placeholder="Choose…"
          options={program.days.map((d) => ({ value: d.id, label: `Day ${d.day_number} (${d.date})${draftLabel(d.status)}` }))}
          onChange={(e) => set('day_id', e.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Start time" type="time" required value={form.start} error={errors.start} onChange={(e) => { set('start', e.target.value); setStartChoice(null) }} />
          <TextInput label="End time" type="time" required value={form.end} error={errors.end} onChange={(e) => { set('end', e.target.value); setEndChoice(null) }} />
        </div>
        {ambiguity(start, startChoice, setStartChoice, 'start time')}
        {ambiguity(end, endChoice, setEndChoice, 'end time')}
        <Select label="Room" value={form.room_id} placeholder="No room yet" options={roomOptions} onChange={(e) => set('room_id', e.target.value)} />
        <Select
          label="Schedule status"
          value={form.schedule_status}
          hint="Changing the time or room of a published session marks it Rescheduled automatically."
          options={[
            { value: 'scheduled', label: 'Scheduled' },
            { value: 'rescheduled', label: 'Rescheduled' },
            { value: 'canceled', label: 'Canceled' },
          ]}
          onChange={(e) => set('schedule_status', e.target.value)}
        />
        <TextInput label="Display order" inputMode="numeric" value={form.display_order} error={errors.display_order} hint="Orders sessions that start at the same time." onChange={(e) => set('display_order', e.target.value)} />
      </section>

      <section aria-labelledby="session-speakers" className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
        <h2 id="session-speakers" className="text-section-heading">
          Speakers
        </h2>
        {form.speakers.length === 0 ? (
          <p className="text-meta">No speakers assigned.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {form.speakers.map((entry, index) => {
              const speaker = program.speakers.find((s) => s.id === entry.speaker_id)
              const name = speaker ? speakerName(speaker) : 'Unknown speaker'
              return (
                <li key={entry.speaker_id} className="flex flex-col gap-2 rounded-button border border-border p-3 sm:flex-row sm:items-end">
                  <div className="grow">
                    <p className="text-label font-semibold">
                      {index + 1}. {name}
                      {speaker && speaker.status !== 'published' && <span className="text-meta"> (draft speaker, not shown until published)</span>}
                    </p>
                    <TextInput
                      label={`Role for ${name}`}
                      value={entry.optional_role}
                      maxLength={100}
                      placeholder="Moderator, panelist…"
                      onChange={(e) => setForm((f) => ({ ...f, speakers: f.speakers.map((s, i) => (i === index ? { ...s, optional_role: e.target.value } : s)) }))}
                    />
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => move(index, -1)} icon={<ArrowUp aria-hidden="true" size={16} />}>
                      <span className="sr-only">Move {name} up</span>
                    </Button>
                    <Button variant="ghost" size="sm" disabled={index === form.speakers.length - 1} onClick={() => move(index, 1)} icon={<ArrowDown aria-hidden="true" size={16} />}>
                      <span className="sr-only">Move {name} down</span>
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setForm((f) => ({ ...f, speakers: f.speakers.filter((_, i) => i !== index) }))}>
                      Remove <span className="sr-only">{name}</span>
                    </Button>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
        {errors.speakers && <ErrorAlert error={errors.speakers} />}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="grow">
            <Select
              label="Add an existing speaker"
              value={addSpeakerId}
              placeholder="Choose a speaker…"
              options={availableSpeakers.map((s) => ({ value: s.id, label: speakerName(s) + draftLabel(s.status) }))}
              onChange={(e) => setAddSpeakerId(e.target.value)}
            />
          </div>
          <Button
            variant="secondary"
            disabled={!addSpeakerId}
            onClick={() => {
              setForm((f) => ({ ...f, speakers: [...f.speakers, { speaker_id: addSpeakerId, optional_role: '' }] }))
              setAddSpeakerId('')
            }}
          >
            Add speaker
          </Button>
        </div>
        <details className="rounded-button border border-border p-3">
          <summary className="min-h-11 cursor-pointer content-center text-label font-semibold">Create a new speaker</summary>
          <div className="mt-2 flex flex-col gap-3">
            <p className="text-meta">Creates a draft speaker and adds them here. Add details and publish them under Speakers.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextInput label="First name" required value={newSpeaker.first} maxLength={100} onChange={(e) => setNewSpeaker((s) => ({ ...s, first: e.target.value }))} />
              <TextInput label="Last name" value={newSpeaker.last} maxLength={100} onChange={(e) => setNewSpeaker((s) => ({ ...s, last: e.target.value }))} />
            </div>
            <ErrorAlert error={speakerError} />
            <div>
              <Button variant="secondary" loading={speakerBusy} disabled={!newSpeaker.first.trim()} onClick={() => void createSpeaker()}>
                Create and add speaker
              </Button>
            </div>
          </div>
        </details>
      </section>

      {conflicts.length > 0 && (
        <section aria-labelledby="session-conflicts" className="flex flex-col gap-2 rounded-card border border-warning-border bg-warning-bg p-4">
          <h2 id="session-conflicts" className="flex items-center gap-2 text-section-heading">
            <TriangleAlert aria-hidden="true" size={20} /> Scheduling conflicts
          </h2>
          <ul className="list-disc pl-5 text-body">
            {conflicts.map((c, i) => (
              <li key={`${c.kind}-${c.other.id}-${i}`}>
                {c.kind === 'room' ? 'Same room' : `${c.speakerName ?? 'A speaker'} is also speaking`} at the same time as “{c.other.title}” ({sessionWhen(c.other, tz)}).
              </li>
            ))}
          </ul>
          <Checkbox label="Save anyway; these overlaps are intentional" checked={acceptConflicts} onChange={(e) => setAcceptConflicts(e.target.checked)} />
        </section>
      )}

      {failure && (
        <Alert tone="error" live>
          {failure}
        </Alert>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <ButtonLink to={adminPath(conference.slug, 'schedule')} variant="secondary">
          Cancel
        </ButtonLink>
        {failure?.startsWith(CONFLICT_MESSAGE) && (
          <Button variant="secondary" onClick={() => void reload()}>
            Discard my changes and load the latest version
          </Button>
        )}
        <Button type="submit" loading={busy}>
          {busy ? 'Saving…' : session ? 'Save session' : 'Create session'}
        </Button>
      </div>
    </form>
  )
}
