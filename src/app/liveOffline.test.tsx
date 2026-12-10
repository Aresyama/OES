import { act, cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OFFLINE_EXPIRED_TEXT, OFFLINE_UNAVAILABLE_TEXT } from '../components/layout/ConferenceLayout'
import { OFFLINE_MAX_AGE_MS } from '../offline/policy'
import type { OfflineSnapshot } from '../offline/snapshot'
import { createMemoryStore, setOfflineStoreForTests } from '../offline/store'
import { createFakeClient, fakeSession } from '../test/fakeSupabase'
import { liveConferenceRow, liveTables } from '../test/liveFixtures'
import { axeViolations, renderRoute } from '../test/renderRoute'

// Offline access in live mode: saving public content, cold launch without a connection, reconnection.
const state = vi.hoisted(() => ({ client: null as unknown, publicClient: null as unknown }))
vi.mock('../config/appMode', () => ({ appMode: 'live', sampleDataNotice: true, resolveAppMode: () => 'live' }))
vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => state.client,
  getPublicSupabaseClient: () => state.publicClient,
  isSupabaseConfigured: () => Boolean(state.client),
}))

const SECRET_EMAIL = 'signin.private@example.test'
const tables = {
  ...liveTables,
  speakers: liveTables.speakers.map((s) => ({ ...(s as object), photo_url: 'speakers/spk-1.jpg' })),
  resources: [{ ...(liveTables.resources[0] as object), availability_status: 'available', url: 'conference-files/program.pdf' }],
  attendee_profiles: [{ id: 'p-1', conference_id: 'conf-1', user_id: 'user-1', first_name: 'Casey', last_name: 'Private', directory_opt_in: true }],
  attendee_directory: [{ attendee_profile_id: 'p-1', conference_id: 'conf-1', user_id: 'user-1', first_name: 'Casey', last_name: 'Private', public_email: SECRET_EMAIL }],
  agenda_entries: [{ conference_id: 'conf-1', user_id: 'user-1', session_id: 'ses-1', added_at: '2026-12-05T00:00:00Z' }],
}

let store: ReturnType<typeof createMemoryStore>
beforeEach(() => {
  store = createMemoryStore()
  setOfflineStoreForTests(store)
})

function connect(offline = false) {
  const fake = createFakeClient({ session: fakeSession('user-1', SECRET_EMAIL), rpcResult: 'verified', tables, offline })
  const anonymous = createFakeClient({ session: null, tables, offline })
  state.client = fake.client
  state.publicClient = anonymous.client
  return { fake, anonymous }
}

async function saveWhileOnline() {
  const { fake, anonymous } = connect()
  renderRoute('/c/oes2027/offline')
  await screen.findByText('Conference information is not saved on this device.')
  await userEvent.click(screen.getByRole('button', { name: 'Save for offline use' }))
  await screen.findByText(/Saved\. You can now browse/)
  cleanup()
  return { fake, anonymous, snapshot: store.records.get('oes2027') as OfflineSnapshot }
}

describe('saving for offline use', () => {
  it('saves public content through the anonymous client with no personal data or file links', async () => {
    const { anonymous, snapshot } = await saveWhileOnline()
    expect(anonymous.raw.from).toHaveBeenCalledWith('sessions')
    expect(anonymous.raw.from).not.toHaveBeenCalledWith('attendee_directory')
    expect(anonymous.raw.from).not.toHaveBeenCalledWith('agenda_entries')
    expect(anonymous.raw.from).not.toHaveBeenCalledWith('attendee_profiles')
    expect(anonymous.raw.storage.from).not.toHaveBeenCalled()
    const json = JSON.stringify(snapshot)
    expect(json).toContain('The Future of the Outdoor Economy (live)')
    expect(json).not.toMatch(/signin\.private|Casey|token=|signed\/|user-1|ses-1","added/)
    expect(snapshot.content.speakers[0].photoUrl).toBeNull()
    expect(snapshot.content.resources[0].url).toBeNull()
  })

  it('reports a failed save without changing an earlier copy', async () => {
    const { snapshot } = await saveWhileOnline()
    const { anonymous } = connect()
    anonymous.setOffline(true)
    renderRoute('/c/oes2027/offline')
    await screen.findByText('Ready offline')
    await userEvent.click(screen.getByRole('button', { name: 'Refresh saved information' }))
    await screen.findByText(/You appear to be offline|could not be saved/)
    expect(store.records.get('oes2027')).toEqual(snapshot)
  })

  it('removes the saved copy only after confirmation', async () => {
    await saveWhileOnline()
    connect()
    renderRoute('/c/oes2027/offline')
    await screen.findByText('Ready offline')
    await userEvent.click(screen.getByRole('button', { name: 'Remove saved information' }))
    expect(store.records.has('oes2027')).toBe(true)
    await screen.findByText(/Remove the saved conference information from this device\?/)
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await screen.findByText(/Removed\. Your account/)
    expect(store.records.has('oes2027')).toBe(false)
  })
})

describe('opening the app without a connection', () => {
  it('shows saved public content with a persistent offline notice', async () => {
    await saveWhileOnline()
    connect(true)
    renderRoute('/c/oes2027/schedule')
    expect(await screen.findByRole('heading', { name: "You're offline" })).toBeInTheDocument()
    expect(screen.getByText(/Showing conference information saved on/)).toBeInTheDocument()
    expect(await screen.findByText('The Future of the Outdoor Economy (live)')).toBeInTheDocument()
    // No agenda changes are offered while offline (no offline writes).
    expect(screen.queryByRole('button', { name: /Add to My Agenda/ })).toBeNull()
    expect(await axeViolations()).toEqual([])
  })

  it('evaluates saved announcement expiry against the current time', async () => {
    const { snapshot } = await saveWhileOnline()
    connect(true)
    renderRoute('/c/oes2027/announcements')
    expect(await screen.findByText('Hello from the database.')).toBeInTheDocument()
    cleanup()
    const past = new Date(Date.now() - 60_000).toISOString()
    store.records.set('oes2027', { ...snapshot, content: { ...snapshot.content, announcements: snapshot.content.announcements.map((a) => ({ ...a, expiresAt: past })) } })
    connect(true)
    renderRoute('/c/oes2027/announcements')
    await screen.findByRole('heading', { name: "You're offline" })
    await screen.findByRole('heading', { level: 1, name: 'Announcements' })
    expect(screen.queryByText('Welcome')).toBeNull()
    expect(screen.queryByText('Hello from the database.')).toBeNull()
  })

  it('re-checks eligibility when the connection returns', async () => {
    await saveWhileOnline()
    const { fake } = connect(true)
    renderRoute('/c/oes2027/schedule')
    await screen.findByRole('heading', { name: "You're offline" })
    fake.setOffline(false)
    const before = fake.raw.rpc.mock.calls.filter(([name]) => name === 'verify_conference_membership').length
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(fake.raw.rpc.mock.calls.filter(([name]) => name === 'verify_conference_membership').length).toBeGreaterThan(before))
  })

  it('explains that nothing is available when no copy was saved', async () => {
    connect(true)
    renderRoute('/c/oes2027/schedule')
    expect(await screen.findByText(OFFLINE_UNAVAILABLE_TEXT)).toBeInTheDocument()
  })

  it('does not present a copy older than seven days', async () => {
    const { snapshot } = await saveWhileOnline()
    store.records.set('oes2027', { ...snapshot, savedAt: new Date(Date.now() - OFFLINE_MAX_AGE_MS - 60_000).toISOString() })
    connect(true)
    renderRoute('/c/oes2027/schedule')
    expect(await screen.findByText(OFFLINE_EXPIRED_TEXT)).toBeInTheDocument()
    expect(screen.queryByText('The Future of the Outdoor Economy (live)')).toBeNull()
  })

  it('discards a corrupt copy', async () => {
    store.records.set('oes2027', { format: 1, slug: 'oes2027', mode: 'live', content: 'broken' })
    connect(true)
    renderRoute('/c/oes2027/schedule')
    expect(await screen.findByText(OFFLINE_UNAVAILABLE_TEXT)).toBeInTheDocument()
    expect(store.records.has('oes2027')).toBe(false)
  })

  it('never shows private features from saved data', async () => {
    await saveWhileOnline()
    connect(true)
    for (const path of ['my-agenda', 'attendees', 'profile', 'my-presentations']) {
      renderRoute(`/c/oes2027/${path}`)
      expect(await screen.findByText('This needs an internet connection')).toBeInTheDocument()
      expect(screen.queryByText(/Casey|signin\.private/)).toBeNull()
      cleanup()
    }
  })

  it('returns to live information after reconnecting', async () => {
    await saveWhileOnline()
    const { fake, anonymous } = connect(true)
    renderRoute('/c/oes2027/schedule')
    await screen.findByRole('heading', { name: "You're offline" })
    fake.setOffline(false)
    anonymous.setOffline(false)
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(screen.queryByRole('heading', { name: "You're offline" })).toBeNull())
    expect(screen.getByText('The Future of the Outdoor Economy (live)')).toBeInTheDocument()
  })
})

describe('conference availability', () => {
  it('removes the saved copy when the conference is no longer published', async () => {
    await saveWhileOnline()
    const fake = createFakeClient({ session: null, tables: { ...tables, conferences: [] } })
    state.client = fake.client
    state.publicClient = fake.client
    renderRoute('/c/oes2027/schedule')
    await waitFor(() => expect(store.records.has('oes2027')).toBe(false))
    expect(liveConferenceRow.slug).toBe('oes2027')
  })
})
