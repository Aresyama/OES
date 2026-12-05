import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeClient, fakeSession, type FakeOptions } from '../test/fakeSupabase'
import { liveTables } from '../test/liveFixtures'
import { axeViolations, renderRoute } from '../test/renderRoute'

// Live personal agenda with a stand-in Supabase client and synthetic rows.
const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('../config/appMode', () => ({ appMode: 'live', sampleDataNotice: true, resolveAppMode: () => 'live' }))
vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => state.client,
  isSupabaseConfigured: () => Boolean(state.client),
}))

const USER = 'user-1'
const base = liveTables.sessions[0] as Record<string, unknown>
const row = (id: string, title: string, start: string, end: string, extra: Record<string, unknown> = {}) => ({
  ...base,
  id,
  title,
  track_id: null,
  room_id: 'room-1',
  featured: false,
  start_at: `2027-10-05T${start}:00+00:00`,
  end_at: `2027-10-05T${end}:00+00:00`,
  ...extra,
})
const entry = (session: string, user = USER) => ({ conference_id: 'conf-1', user_id: user, session_id: session, added_at: '2026-12-05T00:00:00Z' })

// Times in UTC; the conference is in Pacific time (UTC-7 in October).
const sessions = [
  row('ses-a', 'Morning Keynote', '16:00', '17:00'),
  row('ses-b', 'Overlapping Panel', '16:30', '16:55'),
  row('ses-c', 'Adjacent Workshop', '17:00', '18:00'),
  row('ses-canceled', 'Canceled Talk', '18:00', '19:00', { schedule_status: 'canceled' }),
  row('ses-moved', 'Moved Session', '20:00', '21:00', { schedule_status: 'rescheduled' }),
  row('ses-draft', 'Secret Draft Session', '18:00', '19:00', { status: 'draft' }),
]

function tables(entries: unknown[] = []) {
  return { ...liveTables, sessions, session_speakers: [], agenda_entries: entries }
}

function useFake(options: FakeOptions & { entries?: unknown[] } = {}) {
  const { entries, ...rest } = options
  const fake = createFakeClient({ session: fakeSession(USER, 'attendee@example.test'), rpcResult: 'verified', tables: tables(entries), ...rest })
  state.client = fake.client
  return fake
}

const announcer = () => screen.getByTestId('announcer')
const inserts = (fake: ReturnType<typeof useFake>) =>
  fake.raw.from.mock.results.flatMap((r) => (r.value as { insert: { mock: { calls: unknown[][] } } }).insert.mock.calls)

beforeEach(() => {
  state.client = null
})
afterEach(() => {
  vi.useRealTimers()
})

describe('saving sessions', () => {
  it('asks a guest to sign in, then saves the requested session after verification', async () => {
    const fake = useFake({ session: null })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/sessions/ses-a')
    await user.click(await screen.findByRole('button', { name: /Add to My Agenda/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Sign in to MeetCairn' })
    await user.type(within(dialog).getByLabelText(/^Email address/), 'attendee@example.test')
    await user.click(within(dialog).getByRole('button', { name: 'Send verification code' }))
    await user.type(await screen.findByLabelText(/^Verification code/), '123456')
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }))
    expect(await screen.findByText('Adding Morning Keynote to My Agenda.')).toBeInTheDocument()
    await waitFor(() => expect(inserts(fake)).toEqual([[{ conference_id: 'conf-1', user_id: 'user-1', session_id: 'ses-a' }]]))
    await waitFor(() => expect(announcer()).toHaveTextContent('Added to My Agenda.'))
  })

  it('does not complete a pending save for a session canceled meanwhile, and says why', async () => {
    const fake = useFake({ session: null })
    let finishVerification: (v: { data: string; error: null }) => void = () => {}
    fake.raw.rpc.mockImplementationOnce(
      () => new Promise<{ data: string; error: null }>((resolve) => (finishVerification = resolve)),
    )
    const user = userEvent.setup()
    renderRoute('/c/oes2027/sessions/ses-b')
    await user.click(await screen.findByRole('button', { name: /Add to My Agenda/ }))
    await user.type(await screen.findByLabelText(/^Email address/), 'attendee@example.test')
    await user.click(screen.getByRole('button', { name: 'Send verification code' }))
    await user.type(await screen.findByLabelText(/^Verification code/), '123456')
    await user.click(screen.getByRole('button', { name: 'Verify and sign in' }))
    // While the registration is being checked, the session is canceled and content refreshes.
    ;(fake.tables.sessions as Array<Record<string, unknown>>).find((s) => s.id === 'ses-b')!.schedule_status = 'canceled'
    window.dispatchEvent(new Event('online'))
    await waitFor(() => expect(screen.getAllByText('Canceled').length).toBeGreaterThan(0))
    finishVerification({ data: 'verified', error: null })
    expect(await screen.findByText('This session has been canceled, so it was not added to My Agenda.')).toBeInTheDocument()
    expect(inserts(fake)).toEqual([])
  })

  it('does not let a signed-in account without eligibility save, and offers registration options', async () => {
    const fake = useFake({ rpcResult: 'not_matched' })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/sessions/ses-a')
    await user.click(await screen.findByRole('button', { name: /Add to My Agenda/ }))
    expect(await screen.findByRole('dialog', { name: "We couldn't match your conference registration." })).toBeInTheDocument()
    expect(inserts(fake)).toEqual([])
  })

  it('does not treat an MFA-verified administrator assignment as attendee eligibility', async () => {
    const fake = useFake({ rpcResult: 'not_matched', aal: 'aal2', tables: { ...tables(), conference_admins: [{ conference_id: 'conf-1' }] } })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/my-agenda')
    expect(await screen.findByText('Your registration is not currently verified')).toBeInTheDocument()
    expect(screen.getByText(/To access your personal agenda/)).toBeInTheDocument()
    await user.click(screen.getAllByRole('link', { name: 'Schedule' })[0])
    await user.click((await screen.findAllByRole('button', { name: /Add to My Agenda/ }))[0])
    expect(await screen.findByRole('dialog', { name: "We couldn't match your conference registration." })).toBeInTheDocument()
    expect(inserts(fake)).toEqual([])
  })

  it('shows a pending state, prevents duplicate requests and keeps every control in sync', async () => {
    let finish: (v: { error: null }) => void = () => {}
    const fake = useFake({ write: () => new Promise((resolve) => (finish = resolve)) })
    const user = userEvent.setup()
    const { router } = renderRoute('/c/oes2027/schedule?day=day-1')
    const card = (await screen.findByRole('link', { name: 'Morning Keynote' })).closest('article')!
    await user.click(within(card).getByRole('button', { name: /Add to My Agenda/ }))
    const pending = within(card).getByRole('button', { name: /Saving…/ })
    expect(pending).toHaveAttribute('aria-busy', 'true')
    expect(within(card).queryByText('In My Agenda')).not.toBeInTheDocument()
    await user.click(pending)
    await user.click(pending)
    expect(inserts(fake)).toHaveLength(1)
    finish({ error: null })
    expect(await within(card).findByRole('button', { name: /Remove from My Agenda/ })).toBeInTheDocument()
    expect(within(card).getByText('In My Agenda')).toBeInTheDocument()
    await waitFor(() => expect(announcer()).toHaveTextContent('Added to My Agenda.'))

    await router.navigate('/c/oes2027/sessions/ses-a')
    expect(await screen.findByRole('button', { name: /Remove from My Agenda/ })).toBeInTheDocument()
  })

  it('reports a failed save without showing it as saved', async () => {
    useFake({ write: () => Promise.resolve({ error: { code: 'PGRST301', message: 'timeout' } }) })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/sessions/ses-a')
    await user.click(await screen.findByRole('button', { name: /Add to My Agenda/ }))
    expect(await screen.findByText("We couldn't save this session. Please check your connection and try again.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add to My Agenda/ })).toBeInTheDocument()
  })

  it('restores a session whose removal failed', async () => {
    useFake({ entries: [entry('ses-a')], write: () => Promise.reject(new TypeError('Failed to fetch')) })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/sessions/ses-a')
    await user.click(await screen.findByRole('button', { name: /Remove from My Agenda/ }))
    expect(await screen.findByText("We couldn't remove this session. Please try again.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Remove from My Agenda/ })).toBeInTheDocument()
  })

  it('warns about overlaps before adding, but still allows adding', async () => {
    const fake = useFake({ entries: [entry('ses-a')] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/sessions/ses-b')
    expect(
      await screen.findByText(
        /This session overlaps with another session in your agenda\. You can still add it and decide which session to attend later\. Overlaps with: Morning Keynote/,
      ),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Add to My Agenda/ }))
    await waitFor(() => expect(announcer()).toHaveTextContent('Added to My Agenda. It overlaps with Morning Keynote.'))
    expect(inserts(fake)).toHaveLength(1)
  })
})

describe('My Agenda page', () => {
  it('lists saved sessions with status labels, overlaps, unavailable entries and a clean export', async () => {
    useFake({ entries: [entry('ses-a'), entry('ses-b'), entry('ses-c'), entry('ses-canceled'), entry('ses-moved'), entry('ses-draft')] })
    const blobs: Blob[] = []
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob)
      return 'blob:agenda'
    })
    URL.revokeObjectURL = vi.fn()
    const user = userEvent.setup()
    renderRoute('/c/oes2027/my-agenda')

    expect(await screen.findByText('6 saved sessions.')).toBeInTheDocument()
    expect(screen.getByText('2 saved sessions overlap')).toBeInTheDocument()
    const item = (title: string) => screen.getByRole('heading', { name: title }).closest('li')!
    expect(within(item('Morning Keynote')).getByText(/Overlap:/)).toBeInTheDocument()
    expect(within(item('Overlapping Panel')).getByText(/Overlap:/)).toBeInTheDocument()
    expect(within(item('Adjacent Workshop')).queryByText(/Overlap:/)).not.toBeInTheDocument()
    expect(within(item('Canceled Talk')).getByText('Canceled')).toBeInTheDocument()
    expect(within(item('Canceled Talk')).queryByText(/Overlap:/)).not.toBeInTheDocument()
    expect(within(item('Canceled Talk')).getByRole('button', { name: /Remove from My Agenda/ })).toBeInTheDocument()
    expect(within(item('Moved Session')).getByText('Rescheduled')).toBeInTheDocument()
    expect(within(item('Moved Session')).getByText(/1:00 PM to 2:00 PM|1:00 to 2:00 PM/)).toBeInTheDocument()

    // The saved draft is shown generically, never with its private details.
    expect(screen.getByRole('heading', { name: 'No longer available' })).toBeInTheDocument()
    expect(screen.getByText('A session you saved is no longer part of the published schedule.')).toBeInTheDocument()
    expect(screen.queryByText('Secret Draft Session')).not.toBeInTheDocument()

    expect(screen.getByText('Calendar exports reflect the schedule at the time of download. Check the conference app for updates.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Download my agenda (.ics)' }))
    const ics = await blobs[0].text()
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(4)
    expect(ics).toContain('UID:ses-moved@oes2027.conferenceapp')
    expect(ics).toContain('DTSTART:20271005T200000Z')
    expect(ics).not.toContain('Canceled Talk')
    expect(ics).not.toContain('Secret Draft')
    expect(await axeViolations()).toEqual([])
  })

  it('removes an unavailable entry', async () => {
    const fake = useFake({ entries: [entry('ses-draft')] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/my-agenda')
    await user.click(await screen.findByRole('button', { name: /Remove from My Agenda: unavailable session 1/ }))
    expect(await screen.findByText('Your conference, your schedule.')).toBeInTheDocument()
    expect(fake.tables.agenda_entries).toEqual([])
  })

  it('shows the empty state for an eligible attendee with no saved sessions', async () => {
    useFake()
    renderRoute('/c/oes2027/my-agenda')
    expect(await screen.findByText('Your conference, your schedule.')).toBeInTheDocument()
    expect(screen.getByText('Add sessions from the conference schedule to create your personal agenda.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Explore schedule' })).toBeInTheDocument()
  })

  it('asks guests to sign in instead of showing any agenda', async () => {
    useFake({ session: null, entries: [entry('ses-a')] })
    renderRoute('/c/oes2027/my-agenda')
    expect(await screen.findByText('Sign in to create your personal agenda.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText('Morning Keynote')).not.toBeInTheDocument()
  })

  it('reports a failed agenda request as an error, never as an empty agenda', async () => {
    useFake({ entries: [entry('ses-a')], tableErrors: { agenda_entries: true } })
    renderRoute('/c/oes2027/my-agenda')
    expect(await screen.findByText("We couldn't load your agenda")).toBeInTheDocument()
    expect(screen.queryByText('Your conference, your schedule.')).not.toBeInTheDocument()
  })

  it('keeps the agenda after a failed refresh and says so', async () => {
    const tableErrors: Record<string, boolean> = {}
    useFake({ entries: [entry('ses-a')], tableErrors })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/my-agenda')
    expect(await screen.findByRole('link', { name: 'Morning Keynote' })).toBeInTheDocument()
    tableErrors.agenda_entries = true
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText("We couldn't refresh your agenda")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Morning Keynote' })).toBeInTheDocument()
  })

  it('shows sessions saved on another device after a refresh', async () => {
    const fake = useFake({ entries: [entry('ses-a')] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/my-agenda')
    expect(await screen.findByText('1 saved session.')).toBeInTheDocument()
    ;(fake.tables.agenda_entries as unknown[]).push(entry('ses-moved'))
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText('2 saved sessions.')).toBeInTheDocument()
  })

  it('recalculates overlaps when a saved session is rescheduled', async () => {
    const fake = useFake({ entries: [entry('ses-a'), entry('ses-moved')] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/my-agenda')
    expect(await screen.findByText('2 saved sessions.')).toBeInTheDocument()
    expect(screen.queryByText(/saved sessions overlap/)).not.toBeInTheDocument()
    const moved = (fake.tables.sessions as Array<Record<string, unknown>>).find((s) => s.id === 'ses-moved')!
    moved.start_at = '2027-10-05T16:15:00+00:00'
    moved.end_at = '2027-10-05T16:45:00+00:00'
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText('2 saved sessions overlap')).toBeInTheDocument()
  })

  it('switches to owner cleanup when eligibility is revoked: remove only, no new saves', async () => {
    const fake = useFake({ entries: [entry('ses-a')] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/my-agenda')
    expect(await screen.findByRole('link', { name: 'Morning Keynote' })).toBeInTheDocument()
    fake.raw.rpc.mockResolvedValue({ data: 'not_matched', error: null })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(await screen.findByText('Your registration is not currently verified')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Remove from My Agenda/ }))
    await waitFor(() => expect(fake.tables.agenda_entries).toEqual([]))
  })

  it('clears the agenda immediately on sign-out', async () => {
    const fake = useFake({ entries: [entry('ses-a')] })
    renderRoute('/c/oes2027/my-agenda')
    expect(await screen.findByRole('link', { name: 'Morning Keynote' })).toBeInTheDocument()
    fake.setSession(null)
    expect(await screen.findByText('Sign in to create your personal agenda.')).toBeInTheDocument()
    expect(screen.queryByText('Morning Keynote')).not.toBeInTheDocument()
  })
})

describe('Home with a live agenda', () => {
  it('shows the next saved session that is not canceled or finished', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-10-05T17:10:00Z'))
    useFake({ entries: [entry('ses-a'), entry('ses-canceled'), entry('ses-moved')] })
    renderRoute('/c/oes2027')
    const next = (await screen.findByRole('heading', { name: 'Next on your agenda' })).closest('section')!
    expect(await within(next).findByRole('link', { name: 'Moved Session' })).toBeInTheDocument()
    expect(within(next).queryByRole('link', { name: 'Canceled Talk' })).not.toBeInTheDocument()
  })

  it('invites guests to sign in during the conference', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-10-05T17:10:00Z'))
    useFake({ session: null })
    renderRoute('/c/oes2027')
    const next = (await screen.findByRole('heading', { name: 'Next on your agenda' })).closest('section')!
    expect(within(next).getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  })
})
