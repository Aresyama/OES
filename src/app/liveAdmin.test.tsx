import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CONFLICT_MESSAGE } from '../admin/errors'
import { createFakeClient, fakeSession, type FakeOptions } from '../test/fakeSupabase'
import { liveTables } from '../test/liveFixtures'
import { axeViolations, renderRoute } from '../test/renderRoute'

// Conference administration in LIVE mode with a stand-in Supabase client.
// Authorization itself is enforced by the database (supabase/tests 05, 11-13).
const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('../config/appMode', () => ({ appMode: 'live', sampleDataNotice: true, resolveAppMode: () => 'live' }))
vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => state.client,
  isSupabaseConfigured: () => Boolean(state.client),
}))

const ts = '2026-12-01T00:00:00Z'
const adminRows = [{ conference_id: 'conf-1', conferences: { id: 'conf-1', slug: 'oes2027', name: 'Outdoor Economy Summit 2027', status: 'published' } }]
const source = { id: 'src-1', conference_id: 'conf-1', name: 'Registration platform', notes: null, status_mappings: { registered: 'eligible' }, created_by: null, created_at: ts, updated_at: ts }

function useAdmin(options: FakeOptions = {}) {
  const fake = createFakeClient({
    session: fakeSession('admin-1', 'organizer@example.test'),
    aal: 'aal2',
    ...options,
    tables: { ...liveTables, conference_admins: adminRows, conference_registrants: [], conference_memberships: [], audit_log: [], registration_sources: [source], ...options.tables },
  })
  state.client = fake.client
  return fake
}

beforeEach(() => {
  state.client = null
})

describe('conference administration', () => {
  it('refuses conferences the account is not assigned to', async () => {
    useAdmin()
    renderRoute('/admin/c/another-conference')
    expect(await screen.findByRole('heading', { name: 'Conference not available' })).toBeInTheDocument()
  })

  it('shows Unavailable instead of zero when a metric cannot be loaded', async () => {
    useAdmin({ tableErrors: { conference_memberships: true } })
    renderRoute('/admin/c/oes2027')
    const metric = (await screen.findByText('Verified attendees')).closest('div')!
    expect(within(metric).getByText('Unavailable')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Import registrations' })).toHaveAttribute('href', '/admin/c/oes2027/attendees/import')
    expect(screen.getByText('No registrations have been imported yet.')).toBeInTheDocument()
  })

  it('creates a draft day scoped to the conference', async () => {
    const fake = useAdmin()
    const user = userEvent.setup()
    renderRoute('/admin/c/oes2027/program')
    await user.click(await screen.findByRole('button', { name: 'Add day' }))
    await user.click(screen.getByRole('button', { name: 'Create day' }))
    expect(screen.getAllByText('This field is required.').length).toBeGreaterThan(0)
    await user.type(screen.getByLabelText(/^Day number/), '2')
    await user.type(screen.getByLabelText(/^Date/), '2027-10-06')
    expect(await axeViolations()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Create day' }))
    expect(await screen.findByText('Day created as a draft.')).toBeInTheDocument()
    expect(fake.tables.conference_days).toContainEqual(expect.objectContaining({ conference_id: 'conf-1', day_number: 2, date: '2027-10-06' }))
  })

  it('shows a conflict instead of overwriting another organizer’s change', async () => {
    useAdmin({ write: (request) => (request.op === 'update' ? Promise.resolve({ data: [], error: null }) : undefined) })
    const user = userEvent.setup()
    renderRoute('/admin/c/oes2027/sponsors')
    await user.click(await screen.findByRole('button', { name: 'Edit Example Partner' }))
    const name = screen.getByLabelText(/^Name/)
    await user.clear(name)
    await user.type(name, 'Renamed Partner')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect((await screen.findAllByText(CONFLICT_MESSAGE)).length).toBeGreaterThan(0)
    // The organizer's unsaved value is kept for review.
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Renamed Partner')
  })

  it('warns about schedule conflicts and saves sessions atomically with speakers', async () => {
    const save = vi.fn(async (_name: string, _args: Record<string, unknown>) => ({ data: { ...(liveTables.sessions[0] as object), id: 'ses-new' }, error: null }))
    useAdmin({ rpc: (name, args) => (name === 'admin_save_session' ? save(name, args) : undefined) })
    const user = userEvent.setup()
    renderRoute('/admin/c/oes2027/schedule/new')
    await user.type(await screen.findByLabelText(/^Title/), 'Panel discussion')
    await user.selectOptions(screen.getByLabelText(/^Session type/), 'type-1')
    const start = screen.getByLabelText(/^Start time/)
    await user.clear(start)
    await user.type(start, '09:45')
    const end = screen.getByLabelText(/^End time/)
    await user.clear(end)
    await user.type(end, '10:30')
    await user.selectOptions(screen.getByLabelText(/^Room/), 'room-1')
    await user.selectOptions(screen.getByLabelText('Add an existing speaker'), 'spk-1')
    await user.click(screen.getByRole('button', { name: 'Add speaker' }))
    expect(await screen.findByRole('heading', { name: /Scheduling conflicts/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create session' }))
    expect(await screen.findByText(/confirm that you want to save anyway/)).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
    await user.click(screen.getByLabelText('Save anyway; these overlaps are intentional'))
    await user.click(screen.getByRole('button', { name: 'Create session' }))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(save).toHaveBeenCalledWith(
      'admin_save_session',
      expect.objectContaining({
        p_conference_id: 'conf-1',
        p_session_id: null,
        p_session: expect.objectContaining({ title: 'Panel discussion', start_at: '2027-10-05T16:45:00.000Z', end_at: '2027-10-05T17:30:00.000Z', room_id: 'room-1' }),
        p_speakers: [{ speaker_id: 'spk-1', optional_role: null }],
      }),
    )
    expect(await screen.findByRole('heading', { name: 'Schedule' })).toBeInTheDocument()
  })

  it('filters the schedule and duplicates a session as a new draft with its speakers', async () => {
    const save = vi.fn(async (_name: string, _args: Record<string, unknown>) => ({ data: { ...(liveTables.sessions[0] as object), id: 'ses-copy' }, error: null }))
    useAdmin({ rpc: (name, args) => (name === 'admin_save_session' ? save(name, args) : undefined) })
    const user = userEvent.setup()
    renderRoute('/admin/c/oes2027/schedule')
    expect(await screen.findByText('2 of 2 sessions')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Track'), 'track-1')
    expect(screen.getByText('1 of 2 sessions')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await user.selectOptions(screen.getByLabelText('Location'), 'none')
    expect(screen.getByRole('link', { name: 'Sunrise Paddle' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Future of the Outdoor Economy/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await user.click(screen.getByRole('link', { name: 'Duplicate The Future of the Outdoor Economy (live)' }))
    expect(await screen.findByLabelText(/^Title/)).toHaveValue('Copy of The Future of the Outdoor Economy (live)')
    await user.click(screen.getByLabelText('Save anyway; these overlaps are intentional'))
    await user.click(screen.getByRole('button', { name: 'Create session' }))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(save).toHaveBeenCalledWith(
      'admin_save_session',
      expect.objectContaining({
        p_session_id: null,
        p_session: expect.objectContaining({ title: 'Copy of The Future of the Outdoor Economy (live)', room_id: 'room-1', schedule_status: 'scheduled' }),
        p_speakers: [{ speaker_id: 'spk-1', optional_role: null }],
      }),
    )
    expect(save.mock.calls[0][1].p_session).not.toHaveProperty('status')
  })

  it('previews drafts read-only, separate from the attendee app', async () => {
    const draft = { ...(liveTables.sessions[1] as object), id: 'ses-draft', title: 'Unannounced workshop', status: 'draft' }
    useAdmin({ tables: { sessions: [...liveTables.sessions, draft] } })
    renderRoute('/admin/c/oes2027/preview')
    expect(await screen.findByText('Unannounced workshop')).toBeInTheDocument()
    expect(screen.getByText(/Draft preview: not visible to attendees/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Announcements' })).toBeInTheDocument()
    expect(screen.getByText('Hello from the database.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /agenda/i })).not.toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })

  it('adds a registration with the email exactly as entered', async () => {
    const add = vi.fn(async (_name: string, args: Record<string, unknown>) => ({
      data: { id: 'reg-1', conference_id: 'conf-1', registration_email: args.p_email, normalized_email: String(args.p_email).toLowerCase(), full_name: args.p_full_name, registration_status: 'eligible', access_source: 'manual', revoked_reason: null, updated_at: ts },
      error: null,
    }))
    useAdmin({ rpc: (name, args) => (name === 'admin_add_registrant' ? add(name, args) : undefined) })
    const user = userEvent.setup()
    renderRoute('/admin/c/oes2027/attendees')
    await user.click(await screen.findByRole('button', { name: 'Add registration' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add registration' })
    await user.type(within(dialog).getByLabelText(/^Registration email/), 'First.Last+oes@Example.test')
    await user.click(within(dialog).getByRole('button', { name: 'Add registration' }))
    await waitFor(() => expect(add).toHaveBeenCalled())
    expect(add.mock.calls[0][1]).toEqual({ p_conference_id: 'conf-1', p_email: 'First.Last+oes@Example.test', p_full_name: null })
    expect((await screen.findAllByText('First.Last+oes@Example.test')).length).toBeGreaterThan(0)
  })

  it('imports a registration file only after review, sending permitted fields only', async () => {
    const calls: Array<[string, Record<string, unknown>]> = []
    useAdmin({
      rpc: (name, args) => {
        calls.push([name, args])
        if (name === 'admin_preview_registration_import') {
          return Promise.resolve({
            data: {
              token: 'tok-1',
              rows: [
                { row: 2, action: 'new', reason: null, meaning: 'eligible', primary: true, existing: false },
                { row: 3, action: 'revoke', reason: 'negative_status', meaning: 'revoke', primary: true, existing: true },
              ],
            },
            error: null,
          })
        }
        if (name === 'admin_commit_registration_import') {
          return Promise.resolve({ data: { batch_id: 'b-1', completed_at: ts, rows_read: 2, counts: { new: 1, revoked: 1 }, replayed: false }, error: null })
        }
        return undefined
      },
    })
    const user = userEvent.setup()
    renderRoute('/admin/c/oes2027/attendees/import')
    await user.selectOptions(await screen.findByLabelText(/^Registration source/), 'src-1')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    const file = new File(['Full Name,Email,Phone,Status\nAvery Example,avery@example.test,555-0100,Registered\nBlake Sample,blake@example.test,555-0101,Canceled\n'], 'participants.csv', { type: 'text/csv' })
    await user.upload(screen.getByLabelText('Choose registration file'), file)
    expect(await screen.findByText(/2 data rows/)).toBeInTheDocument()
    expect(screen.getByLabelText('Phone')).toHaveValue('ignore')
    await user.click(screen.getByRole('button', { name: 'Preview changes' }))
    expect(await screen.findByText('Choose a meaning for every status value.')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(/"Canceled"/), 'revoke')
    await user.click(screen.getByRole('button', { name: 'Preview changes' }))
    expect(await screen.findByRole('heading', { name: 'Summary' })).toBeInTheDocument()
    expect(calls.some(([name]) => name === 'admin_commit_registration_import')).toBe(false)
    await user.click(screen.getByLabelText('Approve revocation'))
    await user.click(screen.getByRole('button', { name: 'Import' }))
    const dialog = await screen.findByRole('dialog', { name: 'Import these registrations?' })
    await user.click(within(dialog).getByRole('button', { name: 'Import' }))
    expect(await screen.findByRole('heading', { name: 'Import complete' })).toBeInTheDocument()

    const [, preview] = calls.find(([name]) => name === 'admin_preview_registration_import')!
    expect(preview.p_rows).toEqual([
      { row: 2, email: 'avery@example.test', full_name: 'Avery Example', status: 'Registered', registered_at: null },
      { row: 3, email: 'blake@example.test', full_name: 'Blake Sample', status: 'Canceled', registered_at: null },
    ])
    const [, commit] = calls.find(([name]) => name === 'admin_commit_registration_import')!
    expect(JSON.stringify(commit)).not.toContain('555-')
    expect(commit).toMatchObject({ p_token: 'tok-1', p_approved_revocations: [3], p_approved_reinstatements: [], p_excluded_rows: [], p_file_label: 'participants.csv' })
    expect(typeof commit.p_idempotency_key).toBe('string')
  })

  it('lists files and removes only unused ones from storage', async () => {
    const rpc = vi.fn(async (name: string) =>
      name === 'admin_list_assets'
        ? {
            data: [
              { id: 'a-1', kind: 'sponsor_logo', storage_path: 'conf-1/a-1', mime_type: 'image/png', byte_size: 2048, width: 10, height: 10, label: 'logo.png', status: 'ready', created_at: ts, in_use: true, stored: true },
              { id: 'a-2', kind: 'document', storage_path: 'conf-1/a-2', mime_type: 'application/pdf', byte_size: 4096, width: null, height: null, label: 'old.pdf', status: 'ready', created_at: ts, in_use: false, stored: true },
            ],
            error: null,
          }
        : { data: null, error: null },
    )
    const fake = useAdmin({ rpc: (name) => rpc(name) })
    const user = userEvent.setup()
    renderRoute('/admin/c/oes2027/files')
    expect(await screen.findByText('logo.png')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove logo.png' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove old.pdf' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove file' }))
    await waitFor(() => expect(screen.queryByText('old.pdf')).not.toBeInTheDocument())
    expect(fake.raw.storage.from('conference-assets').remove).toHaveBeenCalledWith(['conf-1/a-2'])
    expect(rpc).toHaveBeenCalledWith('admin_forget_asset')
  })
})

describe('trusted file validation in administration (Phase 014)', () => {
  const ts = '2026-12-10T10:00:00Z'
  const pngFile = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0])], 'photo.png', { type: 'image/png' })
  const created = { id: 'asset-9', storage_path: 'conf-1/asset-9', status: 'pending' }

  it('finalizes an upload only after the server check passes', async () => {
    const { uploadAsset } = await import('../admin/uploads')
    const calls: string[] = []
    const fake = useAdmin({
      rpc: (name) => {
        calls.push(name)
        return Promise.resolve({ data: name === 'admin_create_asset' ? created : { ...created, status: 'ready' }, error: null })
      },
      invoke: (name, body) => {
        calls.push(`invoke:${name}:${JSON.stringify(body)}`)
        return Promise.resolve({ data: { ok: true, status: 'passed' }, error: null })
      },
    })
    const check = async () => ({ ok: true as const, type: 'image/png' as const, width: 10, height: 10 })
    const result = await uploadAsset(fake.client, 'conf-1', 'speaker_photo', pngFile(), check)
    expect(result.ok).toBe(true)
    expect(calls).toEqual(['admin_create_asset', 'invoke:validate-conference-asset:{"assetId":"asset-9"}', 'admin_finalize_asset'])
  })

  it('does not finalize a file the server rejects, and explains why', async () => {
    const { uploadAsset } = await import('../admin/uploads')
    const calls: string[] = []
    const fake = useAdmin({
      rpc: (name) => {
        calls.push(name)
        return Promise.resolve({ data: created, error: null })
      },
      invoke: () => Promise.resolve({ data: { ok: false, status: 'failed', reason: 'trailing_data' }, error: null }),
    })
    const check = async () => ({ ok: true as const, type: 'image/png' as const, width: 10, height: 10 })
    const result = await uploadAsset(fake.client, 'conf-1', 'speaker_photo', pngFile(), check)
    expect(result).toMatchObject({ ok: false, stage: 'validate', message: expect.stringContaining('extra data after the picture') })
    expect(calls).not.toContain('admin_finalize_asset')
  })

  it('never treats an unreachable validator as a pass', async () => {
    const { uploadAsset } = await import('../admin/uploads')
    const calls: string[] = []
    const fake = useAdmin({
      rpc: (name) => {
        calls.push(name)
        return Promise.resolve({ data: created, error: null })
      },
      invoke: () => Promise.resolve({ data: null, error: { name: 'FunctionsHttpError', message: 'not found' } }),
    })
    const check = async () => ({ ok: true as const, type: 'image/png' as const, width: 10, height: 10 })
    const result = await uploadAsset(fake.client, 'conf-1', 'speaker_photo', pngFile(), check)
    expect(result).toMatchObject({ ok: false, stage: 'validate', message: expect.stringContaining('could not be checked by the server') })
    expect(calls).not.toContain('admin_finalize_asset')
  })

  it('marks files finalized before server checks and lets organizers check them', async () => {
    let status = 'legacy_unverified'
    const invoke = vi.fn(() => {
      status = 'passed'
      return Promise.resolve({ data: { ok: true, status: 'passed' }, error: null })
    })
    useAdmin({
      rpc: (name) =>
        name === 'admin_list_assets'
          ? Promise.resolve({
              data: [{ id: 'a-1', kind: 'speaker_photo', storage_path: 'conf-1/a-1', mime_type: 'image/jpeg', byte_size: 2048, width: 10, height: 10, label: 'photo.jpg', status: 'ready', created_at: ts, in_use: true, stored: true, validation_status: status }],
              error: null,
            })
          : undefined,
      invoke,
    })
    const user = userEvent.setup()
    renderRoute('/admin/c/oes2027/files')
    expect(await screen.findByText('Not checked by the server')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Check file photo.jpg' }))
    expect(await screen.findByText('Checked')).toBeInTheDocument()
    expect(invoke).toHaveBeenCalledWith('validate-conference-asset', { assetId: 'a-1' })
  })
})

describe('administrator session protection (Phase 014)', () => {
  const tokenWithMfaAt = (ms: number) => {
    const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
    return `${encode({ alg: 'none' })}.${encode({ aal: 'aal2', amr: [{ method: 'totp', timestamp: Math.floor(ms / 1000) }, { method: 'otp', timestamp: Math.floor(ms / 1000) - 60 }] })}.sig`
  }
  const verifiedFactor = [{ id: 'factor-1', factor_type: 'totp', status: 'verified' }]

  afterEach(() => window.localStorage.removeItem('conferenceapp:admin:last-activity'))

  it('reads the MFA verification time from the token for the interface', async () => {
    const { mfaVerifiedAtFromToken } = await import('../auth/mfaToken')
    expect(mfaVerifiedAtFromToken(tokenWithMfaAt(1_800_000_000_000))).toBe(1_800_000_000_000)
    expect(mfaVerifiedAtFromToken('not-a-token')).toBeNull()
    expect(mfaVerifiedAtFromToken(undefined)).toBeNull()
  })

  it('locks administration after 30 minutes without activity, keeps the page, and unlocks with a current code', async () => {
    window.localStorage.setItem('conferenceapp:admin:last-activity', String(Date.now() - 31 * 60 * 1000))
    const fake = useAdmin({ factors: verifiedFactor })
    const user = userEvent.setup()
    renderRoute('/admin/c/oes2027')
    const dialog = await screen.findByRole('dialog', { name: 'Administration locked' })
    expect(within(dialog).getByText(/Unsaved changes on this page are kept/)).toBeInTheDocument()
    await user.type(await within(dialog).findByLabelText(/code/i), '123456')
    await user.click(within(dialog).getByRole('button', { name: 'Verify' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Administration locked' })).not.toBeInTheDocument())
    expect(fake.raw.auth.mfa.challengeAndVerify).toHaveBeenCalled()
    expect(Number(window.localStorage.getItem('conferenceapp:admin:last-activity'))).toBeGreaterThan(Date.now() - 5000)
  })

  it('asks for verification again when the MFA verification is older than 8 hours', async () => {
    const session = { ...fakeSession('admin-1', 'organizer@example.test'), access_token: tokenWithMfaAt(Date.now() - 8 * 60 * 60 * 1000 - 60_000) }
    useAdmin({ session, factors: verifiedFactor })
    renderRoute('/admin/c/oes2027')
    expect(await screen.findByRole('dialog', { name: 'Verify again to continue' })).toBeInTheDocument()
  })

  it('warns before the 8-hour limit and does not lock a recently verified, active administrator', async () => {
    const session = { ...fakeSession('admin-1', 'organizer@example.test'), access_token: tokenWithMfaAt(Date.now() - 8 * 60 * 60 * 1000 + 5 * 60_000) }
    useAdmin({ session, factors: verifiedFactor })
    renderRoute('/admin/c/oes2027')
    expect(await screen.findByText(/verification expires in less than 10 minutes/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
