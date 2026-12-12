import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeClient, fakeSession, fakeUuid, type FakeOptions } from '../test/fakeSupabase'
import { liveTables } from '../test/liveFixtures'
import { axeViolations, renderRoute } from '../test/renderRoute'

// Phase 015A.1: Saved People and private notes, live mode with a stand-in Supabase client.
const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('../config/appMode', () => ({ appMode: 'live', sampleDataNotice: true, resolveAppMode: () => 'live' }))
vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => state.client,
  isSupabaseConfigured: () => Boolean(state.client),
}))

const USER = 'user-1'
const ALEX = fakeUuid(9201)
const BLAKE = fakeUuid(9202)
const OWN = fakeUuid(9300)

const listing = (id: string, first: string, last: string, userId: string, extra: Record<string, unknown> = {}) => ({
  attendee_profile_id: id,
  conference_id: 'conf-1',
  user_id: userId,
  first_name: first,
  last_name: last,
  organization: null,
  professional_title: null,
  biography: null,
  interests: [],
  photo_url: null,
  website_url: null,
  linkedin_url: null,
  public_email: null,
  updated_at: '2026-12-05T00:00:00Z',
  ...extra,
})

const alex = () => listing(ALEX, 'Alex', 'Rivera', 'owner-alex', { organization: 'Coastal Trails Alliance', interests: ['Conservation'] })
const blake = () =>
  listing(BLAKE, 'Blake', 'Chen', 'owner-blake', { organization: 'Example Outfitters', public_email: 'blake.contact@example.test' })
const own = () => listing(OWN, 'Casey', 'Example', USER)
const ownProfile = {
  id: OWN,
  conference_id: 'conf-1',
  user_id: USER,
  first_name: 'Casey',
  last_name: 'Example',
  organization: null,
  professional_title: null,
  biography: null,
  interests: [],
  photo_url: null,
  website_url: null,
  linkedin_url: null,
  public_email: null,
  show_public_email: false,
  directory_opt_in: true,
}

const saved = (target: string, note: string | null = null, version = 0) => ({
  conference_id: 'conf-1',
  owner_user_id: USER,
  target_profile_id: target,
  note,
  note_version: version,
})

function useFake(options: FakeOptions & { savedRows?: unknown[]; directory?: unknown[] } = {}) {
  const { savedRows = [], directory = [alex(), blake(), own()], ...rest } = options
  const fake = createFakeClient({
    session: fakeSession(USER, 'signin.private@example.test'),
    rpcResult: 'verified',
    tables: {
      ...liveTables,
      conferences: liveTables.conferences.map((c) => ({ ...(c as object) })),
      attendee_profiles: [{ ...ownProfile }],
      attendee_directory: directory,
      saved_contacts: savedRows,
      agenda_entries: [],
    },
    ...rest,
  })
  state.client = fake.client
  return fake
}

type Fake = ReturnType<typeof useFake>
const rpcCalls = (fake: Fake, name: string) => fake.raw.rpc.mock.calls.filter((c) => c[0] === name).map((c) => c[1])
const announcer = () => screen.getByTestId('announcer')
/** Visible text in the page (the screen-reader announcer repeats some messages). */
const visible = (text: string | RegExp) => within(screen.getByRole('main')).findByText(text)
const savedTab = () => screen.findByRole('tab', { name: /^Saved People/ })
const cardNames = () =>
  within(screen.getByRole('tabpanel'))
    .queryAllByRole('link')
    .map((a) => a.querySelector('.text-card-heading')?.textContent)
    .filter(Boolean)

beforeEach(() => {
  state.client = null
  localStorage.clear()
  sessionStorage.clear()
})

describe('saving attendees', () => {
  it('saves with one tap, updates the count and keeps list and Saved People in sync', async () => {
    const fake = useFake()
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees')
    expect(await screen.findByRole('tab', { name: 'All Attendees (3)' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByRole('tab', { name: 'Saved People (0)' })).toBeInTheDocument()
    // Never for one's own listing; the star does not open the profile.
    expect(screen.queryByRole('button', { name: 'Save Casey Example' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Save Alex Rivera' }))
    expect(await screen.findByRole('button', { name: 'Remove Alex Rivera from Saved People' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Saved People (1)' })).toBeInTheDocument()
    expect(announcer()).toHaveTextContent('Saved Alex Rivera to Saved People.')
    expect(rpcCalls(fake, 'save_contact')).toEqual([{ p_conference_id: 'conf-1', p_attendee_profile_id: ALEX }])
    expect(screen.getByRole('tab', { name: /^All Attendees/ })).toHaveAttribute('aria-selected', 'true')

    await user.click(await savedTab())
    expect(cardNames()).toEqual(['Alex Rivera'])
    expect(screen.getByText(/Saved people and notes are private to you\. Saving someone does not notify them\./)).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })

  it('prevents duplicate submissions and shows the pending state', async () => {
    const fake = useFake()
    const user = userEvent.setup()
    const original = fake.raw.rpc.getMockImplementation()!
    let release: () => void = () => {}
    fake.raw.rpc.mockImplementation((name: string, args?: Record<string, unknown>) =>
      name === 'save_contact'
        ? new Promise((resolve) => {
            release = () => resolve(original(name, args))
          })
        : original(name, args),
    )
    renderRoute('/c/oes2027/attendees')
    await user.click(await screen.findByRole('button', { name: 'Save Alex Rivera' }))
    const pending = await screen.findByRole('button', { name: 'Saving Alex Rivera…' })
    expect(pending).toHaveAttribute('aria-busy', 'true')
    await user.click(pending)
    expect(rpcCalls(fake, 'save_contact')).toHaveLength(1)
    await act(async () => release())
    expect(await screen.findByRole('button', { name: 'Remove Alex Rivera from Saved People' })).toBeInTheDocument()
    expect(fake.tables.saved_contacts).toHaveLength(1)
  })

  it('recovers from a failed save: the star returns to unsaved and explains', async () => {
    const fake = useFake()
    const user = userEvent.setup()
    const original = fake.raw.rpc.getMockImplementation()!
    fake.raw.rpc.mockImplementation((name: string, args?: Record<string, unknown>) =>
      name === 'save_contact' ? Promise.reject(new TypeError('Failed to fetch')) : original(name, args),
    )
    renderRoute('/c/oes2027/attendees')
    await user.click(await screen.findByRole('button', { name: 'Save Alex Rivera' }))
    expect(await screen.findByText("We couldn't save this person. Please check your connection and try again.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save Alex Rivera' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Saved People (0)' })).toBeInTheDocument()
  })

  it('removes a person without a note directly, and asks first when a note would be deleted', async () => {
    const fake = useFake({ savedRows: [saved(ALEX), saved(BLAKE, 'Fictional note: kayak program', 3)] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees')
    await user.click(await screen.findByRole('button', { name: 'Remove Alex Rivera from Saved People' }))
    expect(await screen.findByRole('button', { name: 'Save Alex Rivera' })).toBeInTheDocument()
    expect(rpcCalls(fake, 'remove_saved_contact')).toEqual([{ p_conference_id: 'conf-1', p_attendee_profile_id: ALEX, p_expected_note_version: 0 }])

    await user.click(screen.getByRole('button', { name: 'Remove Blake Chen from Saved People' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove saved person?' })
    expect(within(dialog).getByText('This will also delete your private note about this person.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Keep person' }))
    expect(rpcCalls(fake, 'remove_saved_contact')).toHaveLength(1)
    expect(fake.tables.saved_contacts).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Remove Blake Chen from Saved People' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Remove saved person?' })).getByRole('button', { name: 'Remove person' }))
    expect(await screen.findByRole('button', { name: 'Save Blake Chen' })).toBeInTheDocument()
    expect(rpcCalls(fake, 'remove_saved_contact')[1]).toEqual({ p_conference_id: 'conf-1', p_attendee_profile_id: BLAKE, p_expected_note_version: 3 })
    expect(fake.tables.saved_contacts).toHaveLength(0)
  })

  it('does not delete a note changed on another device when removing', async () => {
    const fake = useFake({ savedRows: [saved(ALEX)] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees')
    await screen.findByRole('button', { name: 'Remove Alex Rivera from Saved People' })
    // Another device adds a note after this one loaded.
    ;(fake.tables.saved_contacts[0] as Record<string, unknown>).note = 'Added elsewhere'
    ;(fake.tables.saved_contacts[0] as Record<string, unknown>).note_version = 1
    await user.click(screen.getByRole('button', { name: 'Remove Alex Rivera from Saved People' }))
    expect(await visible(/Your note was changed on another device/)).toBeInTheDocument()
    expect(fake.tables.saved_contacts).toHaveLength(1)
  })
})

describe('Saved People tab', () => {
  it('shows a helpful empty state with a way back to the directory', async () => {
    useFake()
    const user = userEvent.setup()
    const { router } = renderRoute('/c/oes2027/attendees?view=saved')
    expect(await screen.findByRole('heading', { name: 'Keep track of the people you meet.' })).toBeInTheDocument()
    expect(screen.getByText("Star attendees you'd like to remember or reconnect with. Your saved people and notes are private.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Browse attendees' }))
    expect(screen.getByRole('tab', { name: 'All Attendees (3)' })).toHaveAttribute('aria-selected', 'true')
    expect(router.state.location.search).toBe('')
  })

  it('distinguishes a failed Saved People load from an empty list, without hiding the directory', async () => {
    const fake = useFake()
    const user = userEvent.setup()
    const original = fake.raw.rpc.getMockImplementation()!
    fake.raw.rpc.mockImplementation((name: string, args?: Record<string, unknown>) =>
      name === 'list_saved_contacts' ? Promise.resolve({ data: null, error: { message: 'boom', code: '500' } }) : original(name, args),
    )
    renderRoute('/c/oes2027/attendees?view=saved')
    expect(await screen.findByText("We couldn't load your saved people")).toBeInTheDocument()
    expect(screen.queryByText('Keep track of the people you meet.')).toBeNull()
    expect(screen.getByRole('tab', { name: 'Saved People' })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'All Attendees (3)' }))
    expect(cardNames()).toContain('Alex Rivera')
    // No stars while saved state is unknown.
    expect(screen.queryByRole('button', { name: 'Save Alex Rivera' })).toBeNull()
    fake.raw.rpc.mockImplementation(original)
    await user.click(screen.getByRole('tab', { name: /^Saved People/ }))
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Keep track of the people you meet.' })).toBeInTheDocument()
  })

  it('searches private notes only within Saved People, never in the shared directory', async () => {
    useFake({ savedRows: [saved(ALEX, 'Fictional: met at the river restoration panel'), saved(BLAKE)] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees?view=saved')
    expect(await screen.findByText('2 saved people')).toBeInTheDocument()
    expect(cardNames()).toEqual(['Blake Chen', 'Alex Rivera'])
    expect(screen.getByText('You have a private note')).toBeInTheDocument()
    // The note itself is not expanded on the card.
    expect(screen.queryByText(/river restoration panel/)).toBeNull()
    await user.type(screen.getByRole('searchbox', { name: 'Search saved people' }), 'restoration panel')
    expect(screen.getByText('1 of 2 saved people match')).toBeInTheDocument()
    expect(cardNames()).toEqual(['Alex Rivera'])
    await user.click(screen.getByRole('tab', { name: 'All Attendees (3)' }))
    expect(screen.getByRole('searchbox', { name: 'Search attendees' })).toHaveValue('restoration panel')
    expect(screen.getByRole('heading', { name: 'No matching attendees' })).toBeInTheDocument()
  })
})

describe('private notes', () => {
  it('adds, edits and deletes a note with a character counter and server-confirmed status', async () => {
    const fake = useFake({ savedRows: [saved(ALEX)] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees?view=saved')
    await user.click(await screen.findByRole('button', { name: 'Add note: Alex Rivera' }))
    const box = screen.getByRole('textbox', { name: 'My private note' })
    expect(box).toHaveAccessibleDescription(expect.stringContaining('Only you can view this note in the app.'))
    expect(box).toHaveAccessibleDescription(expect.stringContaining('0 of 1,000 characters'))
    // The other tab is held while a note is open.
    expect(screen.getByRole('tab', { name: 'All Attendees (3)' })).toBeDisabled()
    await user.type(box, '  Fictional: follow up about <b>trail</b> grants  ')
    expect(screen.getByText('50 of 1,000 characters')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    expect(await screen.findByText('Private note saved.', { selector: 'p' })).toBeInTheDocument()
    expect(rpcCalls(fake, 'set_saved_contact_note')).toEqual([
      { p_conference_id: 'conf-1', p_attendee_profile_id: ALEX, p_note: '  Fictional: follow up about <b>trail</b> grants  ', p_expected_version: 0 },
    ])
    expect(screen.getByText('You have a private note')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit note: Alex Rivera' }))
    const editBox = screen.getByRole('textbox', { name: 'My private note' })
    expect(editBox).toHaveValue('Fictional: follow up about <b>trail</b> grants')
    await user.click(screen.getByRole('button', { name: 'Delete note' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Delete private note?' })).getByRole('button', { name: 'Delete note' }))
    expect(await screen.findByText('Private note deleted.', { selector: 'p' })).toBeInTheDocument()
    expect(screen.queryByText('You have a private note')).toBeNull()
    expect(fake.tables.saved_contacts).toHaveLength(1)
  })

  it('refuses notes over 1,000 characters without contacting the server', async () => {
    const fake = useFake({ savedRows: [saved(ALEX)] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees?view=saved')
    await user.click(await screen.findByRole('button', { name: 'Add note: Alex Rivera' }))
    const box = screen.getByRole('textbox', { name: 'My private note' })
    await user.click(box)
    await user.paste('x'.repeat(1001))
    expect(screen.getByText('1,001 of 1,000 characters')).toBeInTheDocument()
    expect(box).toHaveAttribute('aria-invalid', 'true')
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    expect(screen.getByText('Your note is 1,001 characters. Shorten it to 1,000 or fewer.')).toBeInTheDocument()
    expect(rpcCalls(fake, 'set_saved_contact_note')).toHaveLength(0)
    await user.type(box, '{Backspace}')
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    expect(await screen.findByText('Private note saved.', { selector: 'p' })).toBeInTheDocument()
  })

  it('keeps the text after a failed save and never reports success', async () => {
    const fake = useFake({ savedRows: [saved(ALEX)] })
    const user = userEvent.setup()
    const original = fake.raw.rpc.getMockImplementation()!
    fake.raw.rpc.mockImplementation((name: string, args?: Record<string, unknown>) =>
      name === 'set_saved_contact_note' ? Promise.reject(new TypeError('Failed to fetch')) : original(name, args),
    )
    renderRoute('/c/oes2027/attendees?view=saved')
    await user.click(await screen.findByRole('button', { name: 'Add note: Alex Rivera' }))
    await user.type(screen.getByRole('textbox', { name: 'My private note' }), 'Fictional unsaved thought')
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    expect(await visible(/We couldn't save your note\. Your text is still here\./)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'My private note' })).toHaveValue('Fictional unsaved thought')
    expect(screen.queryByText('Private note saved.')).toBeNull()
  })

  it('never silently overwrites a newer note from another device', async () => {
    const fake = useFake({ savedRows: [saved(ALEX, 'First version', 1)] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees?view=saved')
    await user.click(await screen.findByRole('button', { name: 'Edit note: Alex Rivera' }))
    const box = screen.getByRole('textbox', { name: 'My private note' })
    // The other device saves first.
    Object.assign(fake.tables.saved_contacts[0] as Record<string, unknown>, { note: 'Edited on the phone', note_version: 2 })
    await user.clear(box)
    await user.type(box, 'Edited on the laptop')
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    expect(await visible(/This note was changed on another device\. Your text is still here\./)).toBeInTheDocument()
    expect(box).toHaveValue('Edited on the laptop')
    expect((fake.tables.saved_contacts[0] as Record<string, unknown>).note).toBe('Edited on the phone')
    expect(await screen.findByText('Edited on the phone')).toBeInTheDocument()
    // Saving again after seeing the latest version replaces it deliberately.
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    expect(await screen.findByText('Private note saved.', { selector: 'p' })).toBeInTheDocument()
    expect((fake.tables.saved_contacts[0] as Record<string, unknown>).note).toBe('Edited on the laptop')
  })

  it('asks before navigation discards an unsaved note', async () => {
    useFake({ savedRows: [saved(ALEX)] })
    const user = userEvent.setup()
    const { router } = renderRoute('/c/oes2027/attendees?view=saved')
    await user.click(await screen.findByRole('button', { name: 'Add note: Alex Rivera' }))
    await user.type(screen.getByRole('textbox', { name: 'My private note' }), 'Fictional draft')
    await act(() => router.navigate('/c/oes2027/schedule'))
    const dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' })
    expect(within(dialog).getByText(/Your private note has not been saved/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Stay on this page' }))
    expect(router.state.location.pathname).toBe('/c/oes2027/attendees')
    expect(screen.getByRole('textbox', { name: 'My private note' })).toHaveValue('Fictional draft')
  })

  it('shows the note and star on the attendee profile, in sync with the list', async () => {
    const fake = useFake({ savedRows: [saved(BLAKE, 'Fictional: line one\nline two', 4)] })
    const user = userEvent.setup()
    const { router } = renderRoute(`/c/oes2027/attendees/${BLAKE}`)
    expect(await screen.findByRole('heading', { level: 2, name: 'My private note' })).toBeInTheDocument()
    expect(screen.getByText(/Fictional: line one/)).toHaveClass('whitespace-pre-wrap')
    await user.click(screen.getByRole('button', { name: 'Edit note' }))
    const box = screen.getByRole('textbox', { name: 'My private note' })
    await user.clear(box)
    await user.type(box, 'Fictional updated')
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    expect(await screen.findByText('Fictional updated')).toBeInTheDocument()
    expect(rpcCalls(fake, 'set_saved_contact_note')[0]).toMatchObject({ p_expected_version: 4 })
    expect(await axeViolations()).toEqual([])

    await user.click(screen.getByRole('button', { name: /^Remove from Saved People/ }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Remove saved person?' })).getByRole('button', { name: 'Remove person' }))
    expect(await screen.findByRole('button', { name: /^Save person/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'My private note' })).toBeNull()
    await act(() => router.navigate('/c/oes2027/attendees'))
    expect(await screen.findByRole('button', { name: 'Save Blake Chen' })).toBeInTheDocument()
  })
})

describe('privacy and lifecycle', () => {
  it('drops a saved person who leaves the directory on the next refresh', async () => {
    const fake = useFake({ savedRows: [saved(ALEX, 'Fictional note')] })
    renderRoute('/c/oes2027/attendees?view=saved')
    expect(await screen.findByText('1 saved person')).toBeInTheDocument()
    fake.tables.attendee_directory = (fake.tables.attendee_directory as Array<Record<string, unknown>>).filter((r) => r.attendee_profile_id !== ALEX)
    fake.tables.saved_contacts = []
    await act(async () => window.dispatchEvent(new Event('online')))
    expect(await screen.findByRole('heading', { name: 'Keep track of the people you meet.' })).toBeInTheDocument()
    expect(screen.queryByText('Alex Rivera')).toBeNull()
  })

  it('conceals Saved People while the directory is closed and restores them after reopening', async () => {
    const fake = useFake({ savedRows: [saved(ALEX, 'Fictional note')] })
    renderRoute('/c/oes2027/attendees?view=saved')
    expect(await screen.findByText('1 saved person')).toBeInTheDocument()
    ;(fake.tables.conferences[0] as Record<string, unknown>).directory_open = false
    await act(async () => window.dispatchEvent(new Event('online')))
    expect(await screen.findByRole('heading', { name: 'The attendee directory is currently closed for this conference.' })).toBeInTheDocument()
    expect(screen.queryByText('Alex Rivera')).toBeNull()
    expect(fake.tables.saved_contacts).toHaveLength(1)
    ;(fake.tables.conferences[0] as Record<string, unknown>).directory_open = true
    await act(async () => window.dispatchEvent(new Event('online')))
    expect(await screen.findByText('1 saved person')).toBeInTheDocument()
  })

  it('hides saved people and notes when a refresh fails, until a successful retry', async () => {
    const fake = useFake({ savedRows: [saved(ALEX, 'Fictional secret plan')] })
    const user = userEvent.setup()
    renderRoute(`/c/oes2027/attendees/${ALEX}`)
    expect(await screen.findByText('Fictional secret plan')).toBeInTheDocument()
    const working = fake.raw.rpc.getMockImplementation()
    fake.raw.rpc.mockImplementation(async () => {
      throw new Error('offline')
    })
    await act(async () => window.dispatchEvent(new Event('online')))
    expect(await screen.findByText("We couldn't refresh the attendee directory")).toBeInTheDocument()
    expect(screen.queryByText('Fictional secret plan')).toBeNull()
    fake.raw.rpc.mockImplementation(working!)
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Fictional secret plan')).toBeInTheDocument()
  })

  it('clears the previous account’s saved people and drafts immediately on account switch', async () => {
    const fake = useFake({ savedRows: [saved(ALEX, 'Fictional note of user one')] })
    const user = userEvent.setup()
    renderRoute(`/c/oes2027/attendees/${ALEX}`)
    expect(await screen.findByText('Fictional note of user one')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit note' }))
    await user.type(screen.getByRole('textbox', { name: 'My private note' }), ' draft')
    act(() => fake.setSession(fakeSession('user-2', 'second@example.test')))
    await waitFor(() => expect(screen.queryByText('Fictional note of user one')).toBeNull())
    expect(screen.queryByRole('textbox', { name: 'My private note' })).toBeNull()
    await screen.findByRole('heading', { level: 1, name: 'Alex Rivera' })
    expect(screen.queryByText(/Fictional note of user one/)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'My private note' })).toBeNull()
  })

  it('never writes saved people or notes to browser storage', async () => {
    useFake({ savedRows: [saved(ALEX, 'Fictional storage canary')] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees?view=saved')
    await user.click(await screen.findByRole('button', { name: 'Edit note: Alex Rivera' }))
    await user.type(screen.getByRole('textbox', { name: 'My private note' }), ' more canary')
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    await screen.findByText('Private note saved.', { selector: 'p' })
    const stored = [...Object.values(localStorage), ...Object.values(sessionStorage)].join(' ')
    expect(stored).not.toMatch(/canary|Alex|saved_contact/i)
  })

  it('never logs note text to the console on failures', async () => {
    const fake = useFake({ savedRows: [saved(ALEX)] })
    const user = userEvent.setup()
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m))
    const original = fake.raw.rpc.getMockImplementation()!
    fake.raw.rpc.mockImplementation((name: string, args?: Record<string, unknown>) =>
      name === 'set_saved_contact_note' ? Promise.resolve({ data: null, error: { message: String(args?.p_note), code: 'XX000' } }) : original(name, args),
    )
    renderRoute('/c/oes2027/attendees?view=saved')
    await user.click(await screen.findByRole('button', { name: 'Add note: Alex Rivera' }))
    await user.type(screen.getByRole('textbox', { name: 'My private note' }), 'Fictional console canary')
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    await visible(/We couldn't save your note/)
    const logged = spies.flatMap((s) => s.mock.calls.flat().map(String)).join(' ')
    expect(logged).not.toContain('console canary')
    spies.forEach((s) => s.mockRestore())
  })

  it('treats a refusal for lost eligibility as access ending', async () => {
    const fake = useFake({ savedRows: [saved(ALEX)] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees')
    await screen.findByRole('button', { name: 'Remove Alex Rivera from Saved People' })
    fake.raw.rpc.mockImplementation(async (name: string) =>
      name === 'verify_conference_membership' ? { data: 'not_matched', error: null } : { data: null, error: { hint: 'not_eligible', message: 'x' } },
    )
    await user.click(screen.getByRole('button', { name: 'Save Blake Chen' }))
    expect(await screen.findByRole('heading', { name: 'Directory access is no longer available' })).toBeInTheDocument()
    expect(screen.queryByText('Alex Rivera')).toBeNull()
  })
})

describe('Your conference data', () => {
  it('lists the saved-people count and clears saved people and notes after confirmation', async () => {
    const fake = useFake({
      savedRows: [saved(ALEX, 'note'), saved(BLAKE)],
      rpc: (name) =>
        name === 'my_conference_data'
          ? Promise.resolve({
              data: [
                {
                  conference_id: 'conf-1',
                  conference_name: 'Fictional Summit',
                  conference_status: 'archived',
                  has_profile: true,
                  directory_listed: false,
                  email_shared: false,
                  agenda_count: 0,
                  saved_contact_count: fake.tables.saved_contacts.length,
                },
              ],
              error: null,
            })
          : undefined,
    })
    const user = userEvent.setup()
    renderRoute('/account/data')
    expect(await screen.findByText('Saved people (with private notes): 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear saved people and notes' }))
    const dialog = await screen.findByRole('dialog', { name: 'Clear saved people and notes?' })
    expect(within(dialog).getByText(/they are not notified/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Clear saved people and notes' }))
    expect(await screen.findByText('Saved people and notes cleared.', { selector: 'div *' })).toBeInTheDocument()
    expect(rpcCalls(fake, 'clear_saved_contacts')).toEqual([{ p_conference_id: 'conf-1' }])
    expect(fake.tables.saved_contacts).toHaveLength(0)
    expect(fake.tables.attendee_profiles).toHaveLength(1)
  })
})
