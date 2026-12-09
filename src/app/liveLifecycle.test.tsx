import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeClient, fakeSession, type FakeOptions } from '../test/fakeSupabase'
import { liveConferenceRow, liveTables } from '../test/liveFixtures'
import { axeViolations, renderRoute } from '../test/renderRoute'

// Phase 012 administration (LIVE mode, stand-in client): conference selection,
// create next conference, directory availability and lifecycle explanations.
// Authorization is enforced by the database (supabase/tests/14).
const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('../config/appMode', () => ({ appMode: 'live', sampleDataNotice: true, resolveAppMode: () => 'live' }))
vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => state.client,
  isSupabaseConfigured: () => Boolean(state.client),
}))

const second = { ...liveConferenceRow, id: 'conf-2', slug: 'second-2026', name: 'Second Conference 2026', short_name: 'Second', status: 'archived', start_date: '2026-05-01', end_date: '2026-05-02' }
const assignment = (row: typeof liveConferenceRow) => ({
  conference_id: row.id,
  conferences: { id: row.id, organization_id: row.organization_id, slug: row.slug, name: row.name, status: row.status, start_date: row.start_date, end_date: row.end_date },
})

function useAdmin(options: FakeOptions & { creator?: boolean; assignments?: unknown[] } = {}) {
  const { creator = false, assignments = [assignment(liveConferenceRow)], ...rest } = options
  const fake = createFakeClient({
    session: fakeSession('admin-1', 'organizer@example.test'),
    aal: 'aal2',
    ...rest,
    tables: {
      ...liveTables,
      conferences: [liveConferenceRow, second],
      conference_admins: assignments,
      conference_creators: creator ? [{ organization_id: 'org-1', user_id: 'admin-1' }] : [],
      conference_registrants: [],
      conference_memberships: [],
      audit_log: [],
      registration_sources: [],
      ...rest.tables,
    },
  })
  state.client = fake.client
  return fake
}

beforeEach(() => {
  state.client = null
})

describe('conference selection', () => {
  it('lists assigned conferences with dates and status and switches without mixing state', async () => {
    useAdmin({ assignments: [assignment(liveConferenceRow), assignment(second)] })
    const user = userEvent.setup()
    const { router } = renderRoute('/admin')
    expect(await screen.findByRole('heading', { name: 'Choose a conference' })).toBeInTheDocument()
    const links = screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/admin/c/'))
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/admin/c/oes2027', '/admin/c/second-2026'])
    expect(within(links[0]).getByText('Published')).toBeInTheDocument()
    expect(within(links[1]).getByText('Archived')).toBeInTheDocument()
    expect(within(links[1]).getByText(/May 1\s*.\s*2, 2026/)).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])

    await user.click(links[1])
    expect(await screen.findByText('Second Conference 2026')).toBeInTheDocument()
    await router.navigate('/admin/c/oes2027/settings')
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Conference name/)).toHaveValue(liveConferenceRow.name)
  })

  it('does not open a conference that is not assigned, even if it exists', async () => {
    useAdmin()
    renderRoute('/admin/c/second-2026')
    expect(await screen.findByRole('heading', { name: 'Conference not available' })).toBeInTheDocument()
  })
})

describe('lifecycle explanations', () => {
  it('explains the consequences of archiving before confirming', async () => {
    const fake = useAdmin()
    const user = userEvent.setup()
    renderRoute('/admin/c/oes2027/settings')
    await user.click(await screen.findByRole('button', { name: 'Archive' }))
    const dialog = await screen.findByRole('dialog', { name: 'Archive the conference?' })
    expect(within(dialog).getByText(/Nothing is deleted: sessions, files, registrations, profiles and agendas are kept/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Archive' }))
    expect(await screen.findByText('Conference archived.')).toBeInTheDocument()
    expect(fake.tables.conferences[0]).toMatchObject({ status: 'archived' })
    expect(screen.getByRole('button', { name: 'Return to draft' })).toBeInTheDocument()
  })
})

describe('directory availability', () => {
  it('closes and reopens the directory with an explicit confirmation', async () => {
    const fake = useAdmin()
    const user = userEvent.setup()
    renderRoute('/admin/c/oes2027/settings')
    await user.click(await screen.findByRole('button', { name: 'Close directory' }))
    const dialog = await screen.findByRole('dialog', { name: 'Close the attendee directory?' })
    expect(within(dialog).getByText(/The conference stays published/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Close directory' }))
    expect(await screen.findByText('The attendee directory is closed.')).toBeInTheDocument()
    expect(fake.tables.conferences[0]).toMatchObject({ directory_open: false, status: 'published' })
    await user.click(screen.getByRole('button', { name: 'Reopen directory' }))
    const reopen = await screen.findByRole('dialog', { name: 'Reopen the attendee directory?' })
    expect(within(reopen).getByText(/Nobody is listed, and no email is shared, without their own choice/)).toBeInTheDocument()
    await user.click(within(reopen).getByRole('button', { name: 'Reopen directory' }))
    await waitFor(() => expect(fake.tables.conferences[0]).toMatchObject({ directory_open: true }))
  })
})

describe('create next conference', () => {
  it('is offered only with explicit creation authority', async () => {
    useAdmin()
    const { router } = renderRoute('/admin/c/oes2027/settings')
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Create next conference' })).not.toBeInTheDocument()
    await router.navigate('/admin/c/oes2027/settings/create-next')
    expect(await screen.findByText(/Your account is not authorized to create conferences/)).toBeInTheDocument()
  })

  it('creates a draft conference once, retries safely, and opens it', async () => {
    const created = { conference_id: 'conf-new', slug: 'next-2028', replayed: false, counts: { days: 3, session_types: 1, tracks: 1, venues: 1, rooms: 1, information_items: 0 } }
    let attempts = 0
    const rpc = vi.fn((name: string, _args: Record<string, unknown>) => {
      if (name !== 'create_next_conference') return undefined
      attempts += 1
      if (attempts === 1) return Promise.reject(new TypeError('Failed to fetch'))
      const newRow = { ...liveConferenceRow, id: 'conf-new', slug: 'next-2028', name: 'Next Conference 2028', status: 'draft', start_date: '2028-10-03', end_date: '2028-10-05' }
      fake.tables.conferences.push(newRow)
      fake.tables.conference_admins.push(assignment(newRow))
      return Promise.resolve({ data: { ...created, replayed: attempts > 2 }, error: null })
    })
    const fake = useAdmin({ creator: true, rpc })
    const user = userEvent.setup()
    const { router } = renderRoute('/admin/c/oes2027/settings')
    await user.click(await screen.findByRole('link', { name: 'Create next conference' }))
    expect(await screen.findByRole('heading', { name: 'Step 1 of 3: Details' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText('Enter the new conference name.')).toBeInTheDocument()
    expect(screen.getByText('Enter the start date.')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/^New conference name/), 'Next Conference 2028')
    await user.type(screen.getByLabelText(/^Short name/), 'Next 2028')
    await user.click(screen.getByRole('button', { name: 'Use “next-2028”' }))
    expect(screen.getByText('/c/next-2028')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/^Start date/), '2028-10-03')
    await user.type(screen.getByLabelText(/^End date/), '2028-10-02')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText('The end date must be on or after the start date.')).toBeInTheDocument()
    await user.clear(screen.getByLabelText(/^End date/))
    await user.type(screen.getByLabelText(/^End date/), '2028-10-05')
    expect(await axeViolations()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    expect(await screen.findByRole('heading', { name: 'Step 2 of 3: Configuration to reuse' })).toBeInTheDocument()
    expect(await screen.findByLabelText(/^Session types \(\d+\)$/)).toBeChecked()
    expect(screen.getByLabelText(/^Tracks \(\d+\)$/)).toBeChecked()
    expect(screen.getByLabelText(/^Venues \(\d+\)$/)).not.toBeChecked()
    await user.click(screen.getByLabelText(/^Rooms \(\d+\)$/))
    expect(screen.getByLabelText(/^Venues \(\d+\)$/)).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    const review = await screen.findByRole('region', { name: 'Step 3 of 3: Review and create' })
    expect(within(review).getByText('/c/next-2028')).toBeInTheDocument()
    expect(within(review).getByText(/3 draft days will be created/)).toBeInTheDocument()
    expect(within(review).getByText('Sessions and session times')).toBeInTheDocument()
    await user.click(within(review).getByRole('button', { name: 'Create draft conference' }))
    expect(await within(review).findByText(/It is safe to try again/)).toBeInTheDocument()
    await user.click(within(review).getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { name: 'Draft conference created' })).toBeInTheDocument()
    const calls = rpc.mock.calls.filter(([name]) => name === 'create_next_conference').map(([, args]) => args)
    expect(calls).toHaveLength(2)
    expect(calls[0].p_idempotency_key).toBe(calls[1].p_idempotency_key)
    expect(calls[0]).toMatchObject({
      p_source_conference_id: 'conf-1',
      p_name: 'Next Conference 2028',
      p_short_name: 'Next 2028',
      p_slug: 'next-2028',
      p_start_date: '2028-10-03',
      p_end_date: '2028-10-05',
      p_time_zone: 'America/Los_Angeles',
      p_options: { brand_colors: true, session_types: true, tracks: true, venues: true, rooms: true, information: false },
    })
    expect(calls[0]).not.toHaveProperty('p_organization_id')

    await user.click(screen.getByRole('button', { name: 'Open the new draft conference' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/c/next-2028'))
    expect(await screen.findByText('Next Conference 2028')).toBeInTheDocument()
  })

  it('explains a web address that is already in use', async () => {
    const rpc = (name: string) =>
      name === 'create_next_conference'
        ? Promise.resolve({ data: null, error: { code: '23505', message: 'This web address is already in use', hint: 'slug_taken' } })
        : undefined
    useAdmin({ creator: true, rpc })
    const user = userEvent.setup()
    renderRoute('/admin/c/oes2027/settings/create-next')
    await user.type(await screen.findByLabelText(/^New conference name/), 'Taken 2028')
    await user.type(screen.getByLabelText(/^Short name/), 'Taken')
    await user.type(screen.getByLabelText(/^Web address/), 'oes2027')
    await user.type(screen.getByLabelText(/^Start date/), '2028-10-03')
    await user.type(screen.getByLabelText(/^End date/), '2028-10-03')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await user.click(await screen.findByRole('button', { name: 'Continue' }))
    await user.click(await screen.findByRole('button', { name: 'Create draft conference' }))
    expect(await screen.findByText('This web address is already used by another conference. Choose a different one.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Change web address' }))
    expect(screen.getByLabelText(/^Web address/)).toHaveValue('oes2027')
  })
})

describe('account data after access ends', () => {
  it('lets the owner withdraw consent, clear the agenda and delete the profile for an archived conference', async () => {
    const rows = [
      { conference_id: 'conf-2', conference_name: 'Second Conference 2026', conference_status: 'archived', has_profile: true, directory_listed: true, email_shared: false, agenda_count: 2 },
    ]
    const rpc = vi.fn((name: string, _args: Record<string, unknown>) => {
      if (name === 'my_conference_data') return Promise.resolve({ data: rows, error: null })
      if (name === 'withdraw_directory_consent') {
        rows[0] = { ...rows[0], directory_listed: false }
        return Promise.resolve({ data: null, error: null })
      }
      return undefined
    })
    const fake = createFakeClient({
      session: fakeSession('user-1', 'person@example.test'),
      rpc,
      tables: {
        ...liveTables,
        attendee_profiles: [{ id: 'p-1', conference_id: 'conf-2', user_id: 'user-1' }],
        agenda_entries: [{ conference_id: 'conf-2', user_id: 'user-1', session_id: 'ses-x' }],
      },
    })
    state.client = fake.client
    const user = userEvent.setup()
    renderRoute('/account/data')
    expect(await screen.findByRole('heading', { name: 'Second Conference 2026' })).toBeInTheDocument()
    expect(screen.getByText('Ended (archived)')).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Stop directory listing' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Stop directory listing?' })).getByRole('button', { name: 'Stop listing' }))
    expect(await screen.findByText('Directory listing stopped.')).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('withdraw_directory_consent', { p_conference_id: 'conf-2' })

    await user.click(screen.getByRole('button', { name: 'Clear saved agenda' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Clear your saved agenda?' })).getByRole('button', { name: 'Clear agenda' }))
    await waitFor(() => expect(fake.tables.agenda_entries).toEqual([]))

    await user.click(screen.getByRole('button', { name: 'Delete profile' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Delete your profile?' })).getByRole('button', { name: 'Delete profile' }))
    await waitFor(() => expect(fake.tables.attendee_profiles).toEqual([]))
  })
})
