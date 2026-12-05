import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STALE_CONTENT_MESSAGE } from '../components/conference/ContentFreshness'
import { createFakeClient, fakeSession, type FakeOptions } from '../test/fakeSupabase'
import { liveTables } from '../test/liveFixtures'
import { axeViolations, renderRoute } from '../test/renderRoute'

// Live-mode schedule, status and refresh behavior with synthetic database rows.
const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('../config/appMode', () => ({ appMode: 'live', sampleDataNotice: true, resolveAppMode: () => 'live' }))
vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => state.client,
  isSupabaseConfigured: () => Boolean(state.client),
}))

const ts = '2026-12-01T00:00:00Z'
const base = liveTables.sessions[0] as Record<string, unknown>
const row = (id: string, overrides: Record<string, unknown>) => ({ ...base, id, featured: false, ...overrides })

const tables: Record<string, unknown[]> = {
  ...liveTables,
  conference_days: [
    ...liveTables.conference_days,
    { ...(liveTables.conference_days[0] as object), id: 'day-2', date: '2027-10-06', day_number: 2, title: 'Second Day' },
  ],
  session_types: [
    ...liveTables.session_types,
    { id: 'type-3', conference_id: 'conf-1', name: 'Tide Pool Survey', display_order: 3, status: 'published' },
  ],
  venues: [
    ...liveTables.venues,
    {
      ...(liveTables.venues[0] as object),
      id: 'venue-2',
      name: 'Example Field Station',
      address: '100 Example Road',
      city: 'Example City',
      region: 'CA',
      postal_code: '00000',
      map_url: 'https://maps.example.test/field-station',
      accessibility_notes: 'Gravel path to the meeting point.',
      display_order: 2,
    },
  ],
  rooms: [
    ...liveTables.rooms,
    { ...(liveTables.rooms[0] as object), id: 'room-2', venue_id: 'venue-2', name: 'Trailhead', display_order: 2 },
  ],
  sessions: [
    ...liveTables.sessions,
    row('ses-canceled', {
      title: 'Canceled Panel',
      type_id: 'type-1',
      start_at: '2027-10-05T16:30:00+00:00',
      end_at: '2027-10-05T17:15:00+00:00',
      schedule_status: 'canceled',
    }),
    row('ses-moved', {
      title: 'Moved Workshop',
      track_id: null,
      type_id: 'type-3',
      room_id: 'room-2',
      start_at: '2027-10-05T20:00:00+00:00',
      end_at: '2027-10-05T21:00:00+00:00',
      schedule_status: 'rescheduled',
      notice: 'Wear sturdy shoes. Meet at the trailhead sign.',
    }),
    row('ses-day2', { title: 'Day Two Opening', day_id: 'day-2', start_at: '2027-10-06T16:00:00+00:00', end_at: '2027-10-06T17:00:00+00:00' }),
    row('ses-draft', { title: 'Unpublished Session Fixture', status: 'draft' }),
  ],
  session_speakers: [
    ...liveTables.session_speakers,
    { conference_id: 'conf-1', session_id: 'ses-canceled', speaker_id: 'spk-1', display_order: 0, optional_role: null, created_at: ts },
  ],
}

function useFake(options: FakeOptions = {}) {
  const fake = createFakeClient({ tables, ...options })
  state.client = fake.client
  return fake
}

beforeEach(() => {
  state.client = null
})

afterEach(() => {
  vi.useRealTimers()
})

describe('live schedule', () => {
  it('shows canceled and rescheduled sessions with text labels and hides unpublished sessions', async () => {
    useFake()
    renderRoute('/c/oes2027/schedule?day=day-1')
    const canceled = (await screen.findByRole('link', { name: 'Canceled Panel' })).closest('article')!
    expect(within(canceled).getByText('Canceled')).toBeInTheDocument()
    const moved = screen.getByRole('link', { name: 'Moved Workshop' }).closest('article')!
    expect(within(moved).getByText('Rescheduled')).toBeInTheDocument()
    expect(within(moved).getByText('Tide Pool Survey')).toBeInTheDocument()
    expect(screen.queryByText('Unpublished Session Fixture')).not.toBeInTheDocument()
    expect(screen.getByText('2 concurrent sessions')).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })

  it('hides drafts from an administrator whose policies return them', async () => {
    useFake({ session: fakeSession(), aal: 'aal2', tables: { ...tables, conference_admins: [{ conference_id: 'conf-1' }] } })
    renderRoute('/c/oes2027/schedule?day=day-1')
    expect(await screen.findByRole('link', { name: 'Moved Workshop' })).toBeInTheDocument()
    expect(screen.queryByText('Unpublished Session Fixture')).not.toBeInTheDocument()
  })

  it('filters by configured session type from the URL and clears filters', async () => {
    useFake()
    const user = userEvent.setup()
    const { router } = renderRoute('/c/oes2027/schedule?day=day-1&type=type-3')
    expect(await screen.findByRole('link', { name: 'Moved Workshop' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Canceled Panel' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Session type')).toHaveValue('type-3')
    expect(within(screen.getByLabelText('Session type')).getByRole('option', { name: 'Tide Pool Survey' })).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Track'), 'track-1')
    expect(screen.getByText('No sessions match your filters')).toBeInTheDocument()
    expect(router.state.location.search).toContain('track=track-1')

    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0])
    expect(await screen.findByRole('link', { name: 'Canceled Panel' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?day=day-1')
  })

  it('opens the current conference day while the conference is underway, unless a day was chosen', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-10-06T18:00:00Z'))
    useFake()
    const first = renderRoute('/c/oes2027/schedule')
    expect(await screen.findByRole('link', { name: 'Day Two Opening' })).toBeInTheDocument()
    first.unmount()
    renderRoute('/c/oes2027/schedule?day=day-1')
    expect(await screen.findByRole('link', { name: 'Moved Workshop' })).toBeInTheDocument()
  })
})

describe('live session details', () => {
  it('labels a canceled session and does not offer a calendar download', async () => {
    useFake()
    renderRoute('/c/oes2027/sessions/ses-canceled')
    expect(await screen.findByText('This session has been canceled')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Download calendar file/ })).not.toBeInTheDocument()
    expect(screen.getByText('Calendar download is not available for canceled sessions.')).toBeInTheDocument()
  })

  it('shows a rescheduled session at its current time, with special instructions and a current calendar file', async () => {
    useFake()
    const blobs: Blob[] = []
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob)
      return 'blob:calendar'
    })
    URL.revokeObjectURL = vi.fn()
    const user = userEvent.setup()
    renderRoute('/c/oes2027/sessions/ses-moved')
    expect(await screen.findByText('This session has been rescheduled')).toBeInTheDocument()
    expect(screen.getByText('Special instructions')).toBeInTheDocument()
    expect(screen.getByText('Wear sturdy shoes. Meet at the trailhead sign.')).toBeInTheDocument()
    expect(screen.getByText(/1:00 to 2:00 PM|1:00 PM to 2:00 PM|1:00–2:00 PM|1:00 – 2:00 PM/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Example Field Station' })).toBeInTheDocument()
    expect(screen.getByText(/do not update automatically|reflect the schedule at the time of download/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Download calendar file (.ics)' }))
    const ics = await blobs[0].text()
    expect(ics).toContain('UID:ses-moved@oes2027.conferenceapp')
    expect(ics).toContain('DTSTART:20271005T200000Z')
    expect(ics).toContain('SUMMARY:Moved Workshop')
    expect(ics).toContain('LOCATION:Trailhead\\, Example Field Station')
  })

  it('treats an unpublished session id as not found', async () => {
    useFake()
    renderRoute('/c/oes2027/sessions/ses-draft')
    expect(await screen.findByRole('heading', { name: 'Session not found' })).toBeInTheDocument()
  })
})

describe('live speakers and venues', () => {
  it('lists a speaker’s published sessions, including canceled ones with their label', async () => {
    useFake()
    renderRoute('/c/oes2027/speakers/spk-1')
    const canceled = (await screen.findByRole('link', { name: 'Canceled Panel' })).closest('article')!
    expect(within(canceled).getByText('Canceled')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'The Future of the Outdoor Economy (live)' })).toBeInTheDocument()
  })

  it('shows published location details and safe map and directions links only when they exist', async () => {
    useFake()
    const first = renderRoute('/c/oes2027/venues/venue-2')
    expect(await screen.findByText('100 Example Road, Example City, CA 00000')).toBeInTheDocument()
    expect(screen.getByText('Gravel path to the meeting point.')).toBeInTheDocument()
    const map = screen.getByRole('link', { name: /View map/ })
    expect(map).toHaveAttribute('href', 'https://maps.example.test/field-station')
    expect(map).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByRole('link', { name: /Get directions/ })).toHaveAttribute('target', '_blank')
    expect(screen.getByText('Trailhead')).toBeInTheDocument()
    first.unmount()

    renderRoute('/c/oes2027/venues/venue-1')
    expect(await screen.findByRole('heading', { name: 'Summit Conference Center' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /View map|Get directions/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Location details')).not.toBeInTheDocument()
  })
})

describe('live home page', () => {
  it('excludes canceled sessions from what is happening now', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-10-05T16:45:00Z'))
    useFake()
    renderRoute('/c/oes2027')
    const now = (await screen.findByRole('heading', { name: "What's happening now" })).closest('section')!
    expect(within(now).getByRole('link', { name: 'The Future of the Outdoor Economy (live)' })).toBeInTheDocument()
    expect(within(now).queryByRole('link', { name: 'Canceled Panel' })).not.toBeInTheDocument()
    const next = screen.getByRole('heading', { name: 'Coming up next' }).closest('section')!
    expect(within(next).getByRole('link', { name: 'Moved Workshop' })).toBeInTheDocument()
  })
})

describe('live content refresh', () => {
  it('keeps content after a failed refresh, says so with the last update time, and recovers on retry', async () => {
    const tableErrors: Record<string, boolean> = {}
    const fake = useFake({ tableErrors })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/schedule?day=day-1&q=moved')
    expect(await screen.findByRole('link', { name: 'Moved Workshop' })).toBeInTheDocument()
    expect(screen.getByText(/^Updated \d/)).toBeInTheDocument()

    tableErrors.sessions = true
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    const banner = await screen.findByText(STALE_CONTENT_MESSAGE)
    const alert = banner.closest<HTMLElement>('[role="status"]')!
    expect(within(alert).getByText(/^Last updated \d/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Moved Workshop' })).toBeInTheDocument()
    expect(screen.getByLabelText('Search sessions')).toHaveValue('moved')

    tableErrors.sessions = false
    const calls = fake.raw.from.mock.calls.length
    await user.click(within(alert).getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.queryByText(STALE_CONTENT_MESSAGE)).not.toBeInTheDocument())
    expect(fake.raw.from.mock.calls.length).toBeGreaterThan(calls)
    expect(screen.getByRole('link', { name: 'Moved Workshop' })).toBeInTheDocument()
  })
})
