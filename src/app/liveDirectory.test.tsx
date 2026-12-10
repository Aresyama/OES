import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeClient, fakeSession, fakeUuid, type FakeOptions, type WriteRequest } from '../test/fakeSupabase'
import { liveTables } from '../test/liveFixtures'
import { axeViolations, renderRoute } from '../test/renderRoute'

// Live attendee profiles and directory with a stand-in Supabase client and synthetic rows.
const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('../config/appMode', () => ({ appMode: 'live', sampleDataNotice: true, resolveAppMode: () => 'live' }))
vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => state.client,
  isSupabaseConfigured: () => Boolean(state.client),
}))

const USER = 'user-1'
const ALEX = fakeUuid(9001)
const BLAKE = fakeUuid(9002)
const OWN = fakeUuid(9100)

const listing = (id: string, first: string, last: string, extra: Record<string, unknown> = {}) => ({
  attendee_profile_id: id,
  conference_id: 'conf-1',
  user_id: `owner-of-${first}`,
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

const others = [
  listing(BLAKE, 'Blake', 'Chen', {
    organization: 'Example Outfitters',
    professional_title: 'Founder',
    biography: 'Builds fictional paddling programs.',
    interests: ['Entrepreneurship', 'Outdoor recreation'],
    website_url: 'https://blake.example.org',
    linkedin_url: 'https://www.linkedin.com/in/blake-example',
    public_email: 'blake.contact@example.test',
  }),
  listing(ALEX, 'Alex', 'Rivera', {
    organization: 'Coastal Trails Alliance',
    professional_title: 'Director',
    interests: ['Trails and infrastructure', 'conservation'],
  }),
]

const ownRow = (extra: Record<string, unknown> = {}) => ({
  id: OWN,
  conference_id: 'conf-1',
  user_id: USER,
  first_name: 'Casey',
  last_name: 'Example',
  organization: 'Example Collaborative',
  professional_title: 'Coordinator',
  biography: null,
  interests: ['Partnerships'],
  photo_url: null,
  website_url: null,
  linkedin_url: null,
  public_email: null,
  show_public_email: false,
  directory_opt_in: false,
  ...extra,
})

function useFake(options: FakeOptions & { profiles?: unknown[]; directory?: unknown[] } = {}) {
  const { profiles = [], directory = others, ...rest } = options
  const fake = createFakeClient({
    session: fakeSession(USER, 'signin.private@example.test'),
    rpcResult: 'verified',
    tables: {
      ...liveTables,
      attendee_profiles: profiles,
      attendee_directory: directory,
      agenda_entries: [{ conference_id: 'conf-1', user_id: USER, session_id: 'ses-1', added_at: '2026-12-05T00:00:00Z' }],
    },
    ...rest,
  })
  state.client = fake.client
  return fake
}

type Fake = ReturnType<typeof useFake>
const h1 = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })
const announcer = () => screen.getByTestId('announcer')
const builders = (fake: Fake, table: string) =>
  fake.raw.from.mock.calls.flatMap((call, i) => (call[0] === table ? [fake.raw.from.mock.results[i].value] : [])) as Array<
    Record<string, { mock: { calls: unknown[][] } }>
  >
const calls = (fake: Fake, table: string, method: string) => builders(fake, table).flatMap((b) => b[method].mock.calls)
const directoryNames = () =>
  within(screen.getByRole('main'))
    .getAllByRole('link')
    .map((a) => a.querySelector('.text-card-heading')?.textContent)
    .filter(Boolean)

beforeEach(() => {
  state.client = null
})
afterEach(() => {
  vi.useRealTimers()
})

async function signIn(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Account' }))
  await user.click(within(await screen.findByRole('dialog', { name: 'Account' })).getByRole('button', { name: 'Sign in' }))
  await user.type(await screen.findByLabelText(/^Email address/), 'attendee@example.test')
  await user.click(screen.getByRole('button', { name: 'Send verification code' }))
  await user.type(await screen.findByLabelText(/^Verification code/), '123456')
  await user.click(screen.getByRole('button', { name: 'Verify and sign in' }))
}

describe('optional onboarding', () => {
  it('invites a verified attendee without a profile, without requiring it', async () => {
    useFake({ session: null })
    const user = userEvent.setup()
    const { router } = renderRoute('/c/oes2027')
    await signIn(user)
    const dialog = await screen.findByRole('dialog', { name: 'Make the most of your conference.' })
    expect(within(dialog).getByText("Build your personal agenda and, if you'd like, connect with fellow conference attendees.")).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Explore the schedule' })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Set up my profile' }))
    expect(router.state.location.pathname).toBe('/c/oes2027/profile')
    expect(await h1('My profile')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' })).not.toBeChecked()
  })

  it('closes with "Not now" and does not interrupt again while browsing', async () => {
    useFake({ session: null })
    const user = userEvent.setup()
    const { router } = renderRoute('/c/oes2027')
    await signIn(user)
    const dialog = await screen.findByRole('dialog', { name: 'Make the most of your conference.' })
    await user.click(within(dialog).getByRole('button', { name: 'Not now' }))
    await act(() => router.navigate('/c/oes2027/my-agenda'))
    await act(() => router.navigate('/c/oes2027'))
    expect(screen.queryByRole('dialog', { name: 'Make the most of your conference.' })).toBeNull()
  })

  it('shows the ordinary confirmation to attendees who already have a profile', async () => {
    useFake({ session: null, profiles: [ownRow()] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027')
    await signIn(user)
    expect(await screen.findByRole('dialog', { name: "You're signed in." })).toBeInTheDocument()
  })
})

describe('creating and editing a profile', () => {
  it('validates, creates a private profile with permitted fields only and confirms after the server', async () => {
    const fake = useFake()
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    expect(await screen.findByText(/You haven't created a conference profile/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' })).toBeDisabled()
    expect(screen.getByLabelText('Contact email')).toHaveValue('')

    await user.click(screen.getByRole('button', { name: 'Create profile' }))
    expect(screen.getByText('Enter your first name.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^First name/)).toHaveFocus()
    expect(calls(fake, 'attendee_profiles', 'insert')).toHaveLength(0)

    await user.type(screen.getByLabelText(/^First name/), '  Casey ')
    await user.type(screen.getByLabelText(/^Last name/), 'Example')
    await user.type(screen.getByLabelText('LinkedIn URL'), 'https://example.org/casey')
    await user.click(screen.getByRole('button', { name: 'Create profile' }))
    expect(screen.getByText(/Enter your LinkedIn profile address/)).toBeInTheDocument()
    await user.clear(screen.getByLabelText('LinkedIn URL'))

    await user.click(screen.getByRole('button', { name: 'Conservation' }))
    expect(screen.getByRole('button', { name: 'Conservation' })).toHaveAttribute('aria-pressed', 'true')
    await user.type(screen.getByLabelText('Add your own interest'), '  conservation {Enter}')
    expect(screen.getByText(/conservation is already in your interests/i)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Add your own interest'), 'River   restoration{Enter}')
    expect(screen.getByText('You have unsaved changes.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create profile' }))

    expect(await screen.findByText(/Your profile has been created/)).toBeInTheDocument()
    const inserted = calls(fake, 'attendee_profiles', 'insert')
    expect(inserted).toHaveLength(1)
    expect(inserted[0][0]).toEqual({
      first_name: 'Casey',
      last_name: 'Example',
      organization: null,
      professional_title: null,
      biography: null,
      interests: ['Conservation', 'River restoration'],
      website_url: null,
      linkedin_url: null,
      public_email: null,
      conference_id: 'conf-1',
      user_id: USER,
    })
    expect(screen.getByText('Your profile is private.')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' })).not.toBeChecked()
    expect(screen.queryByText('You have unsaved changes.')).toBeNull()
    expect(screen.queryByText('signin.private@example.test')).toBeNull()
  })

  it('sends only changed fields, shows the pending state and prevents duplicate submissions', async () => {
    let finish: (v: { data: unknown; error: null }) => void = () => {}
    const fake = useFake({
      profiles: [ownRow({ directory_opt_in: true })],
      write: (request) =>
        request.op === 'update'
          ? new Promise((resolve) => {
              finish = resolve
            })
          : undefined,
    })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    const title = await screen.findByLabelText('Professional title')
    await user.clear(title)
    await user.type(title, 'Program Manager')
    const save = screen.getByRole('button', { name: 'Save changes' })
    await user.click(save)
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Saving…' }))
    const updates = calls(fake, 'attendee_profiles', 'update')
    expect(updates).toEqual([[{ professional_title: 'Program Manager' }]])
    expect(screen.queryByText('Your profile has been updated.')).toBeNull()

    await act(async () => finish({ data: [{ ...ownRow({ directory_opt_in: true }), professional_title: 'Program Manager' }], error: null }))
    expect(await screen.findByText('Your profile has been updated.')).toBeInTheDocument()
    expect(announcer()).toHaveTextContent('Your profile has been updated.')
  })

  it('keeps entered values after a failed save and never reports success', async () => {
    const fake = useFake({
      profiles: [ownRow()],
      write: (request) => (request.op === 'update' ? Promise.reject(new Error('offline')) : undefined),
    })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    const org = await screen.findByLabelText('Organization')
    await user.clear(org)
    await user.type(org, 'New Organization')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText("We couldn't save your changes. Please try again.")).toBeInTheDocument()
    expect(screen.getByLabelText('Organization')).toHaveValue('New Organization')
    expect(screen.getByText('You have unsaved changes.')).toBeInTheDocument()
    expect(screen.queryByText('Your profile has been updated.')).toBeNull()
    expect(fake.tables.attendee_profiles).toEqual([ownRow()])
  })

  it('never includes consent in an ordinary save, so a stale form cannot restore it', async () => {
    const fake = useFake({ profiles: [ownRow({ directory_opt_in: true, public_email: 'casey@example.org', show_public_email: true })] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    const bio = await screen.findByLabelText(/^Short biography/)
    await user.type(bio, 'Fictional biography.')
    // Consent withdrawn elsewhere (another device) while the form is open.
    const row = fake.tables.attendee_profiles[0] as Record<string, unknown>
    row.directory_opt_in = false
    row.show_public_email = false
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Your profile has been updated.')
    expect(calls(fake, 'attendee_profiles', 'update')).toEqual([[{ biography: 'Fictional biography.' }]])
    expect(row).toMatchObject({ directory_opt_in: false, show_public_email: false })
    expect(screen.getByText('Your profile is private.')).toBeInTheDocument()
  })
})

describe('directory and email consent', () => {
  it('publishes only after showing what becomes visible and the server confirms', async () => {
    let finish: (v: { data: unknown; error: null }) => void = () => {}
    const fake = useFake({
      profiles: [ownRow({ public_email: 'casey@example.org' })],
      write: (request: WriteRequest) =>
        request.op === 'update' && 'directory_opt_in' in (request.row ?? {})
          ? new Promise((resolve) => {
              finish = resolve
            })
          : undefined,
    })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    const consent = await screen.findByRole('checkbox', { name: 'Include my profile in the attendee directory' })
    expect(consent).not.toBeChecked()
    expect(consent).toHaveAccessibleDescription(/Other verified conference attendees will be able to view/)
    expect(screen.getByRole('checkbox', { name: 'Share my contact email with other verified attendees' })).toBeDisabled()

    await user.click(consent)
    const dialog = screen.getByRole('dialog', { name: 'Include your profile in the attendee directory?' })
    for (const field of ['Name', 'Professional title', 'Organization', 'Professional interests']) {
      expect(within(dialog).getAllByText(field).length).toBeGreaterThan(0)
    }
    expect(within(dialog).queryByText('casey@example.org')).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Include my profile' }))
    expect(calls(fake, 'attendee_profiles', 'update')).toEqual([[{ directory_opt_in: true }]])
    expect(screen.getByText('Your profile is private.')).toBeInTheDocument()

    await act(async () => finish({ data: [ownRow({ public_email: 'casey@example.org', directory_opt_in: true })], error: null }))
    expect(await screen.findByText('Your profile is visible to verified conference attendees.')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Share my contact email with other verified attendees' })).not.toBeChecked()
  })

  it('shares and withdraws the contact email separately, and rejoining never restores it', async () => {
    const fake = useFake({ profiles: [ownRow({ public_email: 'casey@example.org', directory_opt_in: true })], directory: [] })
    fake.tables.attendee_directory = []
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    const email = await screen.findByRole('checkbox', { name: 'Share my contact email with other verified attendees' })
    expect(email).toHaveAccessibleDescription(/Your sign-in email remains private/)
    await user.click(email)
    await waitFor(() => expect(email).toBeChecked())
    expect(announcer()).toHaveTextContent('Your contact email is now shared in your directory profile.')
    expect(within(screen.getByRole('region', { name: 'Preview' })).getByText('casey@example.org')).toBeInTheDocument()

    await user.click(email)
    await waitFor(() => expect(email).not.toBeChecked())
    expect(calls(fake, 'attendee_profiles', 'update').slice(-1)).toEqual([[{ show_public_email: false }]])
    expect(within(screen.getByRole('region', { name: 'Preview' })).queryByText('casey@example.org')).toBeNull()

    await user.click(email)
    await waitFor(() => expect(email).toBeChecked())
    await user.click(screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' }))
    await waitFor(() => expect(fake.raw.rpc).toHaveBeenCalledWith('withdraw_directory_consent', { p_conference_id: 'conf-1' }))
    expect(await screen.findByText('Your profile is private.')).toBeInTheDocument()
    expect(fake.tables.attendee_directory).toEqual([])

    await user.click(screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' }))
    await user.click(screen.getByRole('button', { name: 'Include my profile' }))
    expect(await screen.findByText('Your profile is visible to verified conference attendees.')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Share my contact email with other verified attendees' })).not.toBeChecked()
    expect((fake.tables.attendee_directory[0] as Record<string, unknown>).public_email).toBeNull()
  })

  it('does not publish unsaved edits: publishing waits until they are saved or discarded', async () => {
    useFake({ profiles: [ownRow()] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    await user.type(await screen.findByLabelText('Organization'), ' Updated')
    const consent = screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' })
    expect(consent).toBeDisabled()
    expect(screen.getByText('Save or discard your profile changes first.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Discard changes' }))
    expect(consent).toBeEnabled()
    expect(screen.getByLabelText('Organization')).toHaveValue('Example Collaborative')
  })

  it('reports a refused consent change without showing it as published', async () => {
    useFake({ profiles: [ownRow()], write: (r) => (r.op === 'update' ? Promise.resolve({ data: [], error: null }) : undefined) })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    await user.click(await screen.findByRole('checkbox', { name: 'Include my profile in the attendee directory' }))
    await user.click(screen.getByRole('button', { name: 'Include my profile' }))
    expect(await screen.findAllByText("We couldn't update your directory settings. Please try again.")).not.toHaveLength(0)
    expect(screen.getByText('Your profile is private.')).toBeInTheDocument()
  })
})

describe('contact-email changes and unsaved edits', () => {
  it('turns email sharing off when the shared contact email changes, until the attendee shares it again', async () => {
    const fake = useFake({ profiles: [ownRow({ directory_opt_in: true, public_email: 'casey@example.org', show_public_email: true })] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    const email = await screen.findByRole('checkbox', { name: 'Share my contact email with other verified attendees' })
    expect(email).toBeChecked()
    const field = screen.getByLabelText(/^Contact email/)
    await user.clear(field)
    await user.type(field, 'casey.new@example.org')
    expect(screen.getByText(/Changing or removing your contact email turns off email sharing/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText(/Email sharing is now off because your contact email changed/)).toBeInTheDocument()
    expect(calls(fake, 'attendee_profiles', 'update')).toEqual([[{ public_email: 'casey.new@example.org' }]])
    expect(email).not.toBeChecked()
    expect(fake.tables.attendee_directory.find((r) => (r as { attendee_profile_id: string }).attendee_profile_id === OWN)).toMatchObject({
      public_email: null,
    })
    expect(within(screen.getByRole('region', { name: 'Preview' })).queryByText('casey.new@example.org')).toBeNull()

    await user.click(email)
    await waitFor(() => expect(email).toBeChecked())
    expect(within(screen.getByRole('region', { name: 'Preview' })).getByText('casey.new@example.org')).toBeInTheDocument()
  })

  it('clearing a shared contact email ends sharing', async () => {
    const fake = useFake({ profiles: [ownRow({ directory_opt_in: true, public_email: 'casey@example.org', show_public_email: true })] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    await user.clear(await screen.findByLabelText(/^Contact email/))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Your profile has been updated.')
    expect(screen.getByRole('checkbox', { name: 'Share my contact email with other verified attendees' })).not.toBeChecked()
    expect((fake.tables.attendee_profiles[0] as Record<string, unknown>).show_public_email).toBe(false)
  })

  it('lets an attendee withdraw email sharing and directory participation while other edits are unsaved', async () => {
    const fake = useFake({ profiles: [ownRow({ directory_opt_in: true, public_email: 'casey@example.org', show_public_email: true })] })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    await user.type(await screen.findByLabelText('Organization'), ' Updated')
    const email = screen.getByRole('checkbox', { name: 'Share my contact email with other verified attendees' })
    const listed = screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' })
    expect(email).toBeEnabled()
    expect(listed).toBeEnabled()
    await user.click(email)
    await waitFor(() => expect(email).not.toBeChecked())
    await user.click(listed)
    await waitFor(() => expect(fake.raw.rpc).toHaveBeenCalledWith('withdraw_directory_consent', { p_conference_id: 'conf-1' }))
    expect(await screen.findByText('Your profile is private.')).toBeInTheDocument()
    // The unrelated draft is kept and still unsaved.
    expect(screen.getByLabelText('Organization')).toHaveValue('Example Collaborative Updated')
    expect(screen.getByText('You have unsaved changes.')).toBeInTheDocument()
    expect(calls(fake, 'attendee_profiles', 'update').flat()).not.toContainEqual(expect.objectContaining({ organization: expect.anything() }))
  })

  it('asks before in-app navigation discards unsaved edits', async () => {
    useFake({ profiles: [ownRow()] })
    const user = userEvent.setup()
    const { router } = renderRoute('/c/oes2027/profile')
    await user.type(await screen.findByLabelText('Organization'), ' Updated')
    await user.click(screen.getAllByRole('link', { name: 'Schedule' })[0])
    const dialog = await screen.findByRole('dialog', { name: 'You have unsaved changes.' })
    expect(within(dialog).getByText(/If you leave this page, they will be discarded/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Continue editing' }))
    expect(router.state.location.pathname).toBe('/c/oes2027/profile')
    expect(screen.getByLabelText('Organization')).toHaveValue('Example Collaborative Updated')
    expect(screen.queryByRole('dialog', { name: 'You have unsaved changes.' })).toBeNull()

    await user.click(screen.getAllByRole('link', { name: 'Schedule' })[0])
    await user.click(within(await screen.findByRole('dialog', { name: 'You have unsaved changes.' })).getByRole('button', { name: 'Discard changes' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/oes2027/schedule'))
  })

  it('does not ask when nothing changed, and never holds up sign-out', async () => {
    const fake = useFake({ profiles: [ownRow()] })
    const user = userEvent.setup()
    const { router } = renderRoute('/c/oes2027/profile')
    await screen.findByLabelText('Organization')
    await user.click(screen.getAllByRole('link', { name: 'Schedule' })[0])
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/oes2027/schedule'))
    expect(screen.queryByRole('dialog', { name: 'You have unsaved changes.' })).toBeNull()

    await act(async () => router.navigate('/c/oes2027/profile'))
    await user.type(await screen.findByLabelText('Organization'), ' Updated')
    await user.click(screen.getByRole('button', { name: /^Account: signed in/ }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Account' })).getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/oes2027'))
    expect(fake.raw.auth.signOut).toHaveBeenCalled()
    expect(screen.queryByRole('dialog', { name: 'You have unsaved changes.' })).toBeNull()
    expect(screen.queryByDisplayValue('Example Collaborative Updated')).toBeNull()
  })
})

describe('removing a profile', () => {
  it('deletes the profile and its listing after confirmation, keeping the agenda and account', async () => {
    const fake = useFake({ profiles: [ownRow({ directory_opt_in: true })], directory: [] })
    fake.tables.attendee_directory = [listing(OWN, 'Casey', 'Example')]
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    await user.click(await screen.findByRole('button', { name: 'Remove my profile' }))
    const dialog = screen.getByRole('dialog', { name: 'Remove your conference profile?' })
    expect(within(dialog).getByText(/This does not delete your account/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Remove profile' }))
    expect(await screen.findByText(/You haven't created a conference profile/)).toBeInTheDocument()
    expect(announcer()).toHaveTextContent('Your conference profile has been removed.')
    expect(fake.tables.attendee_profiles).toEqual([])
    expect(fake.tables.attendee_directory).toEqual([])
    expect(fake.tables.agenda_entries).toHaveLength(1)
    expect(fake.raw.auth.signOut).not.toHaveBeenCalled()
  })
})

describe('attendee directory', () => {
  it('lets an eligible attendee without a profile browse, search and filter, reading approved columns only', async () => {
    const fake = useFake()
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees')
    await screen.findByText('2 attendees')
    expect(screen.getByText('Connect with conference participants who have chosen to share their professional profiles.')).toBeInTheDocument()
    expect(screen.getByText('Participation in the directory is optional. You control whether your own profile appears here.')).toBeInTheDocument()
    expect(directoryNames()).toEqual(['Blake Chen', 'Alex Rivera'])
    expect(calls(fake, 'attendee_directory', 'select')).toEqual([
      [
        'attendee_profile_id, conference_id, first_name, last_name, organization, professional_title, biography, interests, website_url, linkedin_url, public_email, speaker_id',
      ],
    ])
    expect(calls(fake, 'attendee_profiles', 'select').flat().join()).not.toMatch(/user_id|photo_url/)

    const search = screen.getByRole('searchbox', { name: 'Search attendees' })
    await user.type(search, 'outfitters')
    expect(screen.getByText('1 of 2 attendees match')).toBeInTheDocument()
    await user.clear(search)
    await user.type(search, 'director')
    expect(directoryNames()).toEqual(['Alex Rivera'])
    await user.clear(search)
    await user.type(search, 'entrepreneurship')
    expect(directoryNames()).toEqual(['Blake Chen'])
    await user.clear(search)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Interest' }), 'conservation')
    expect(directoryNames()).toEqual(['Alex Rivera'])
    await user.type(search, 'nobody')
    expect(screen.getByRole('heading', { name: 'No matching attendees' })).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0])
    expect(screen.getByText('2 attendees')).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])

    await user.click(screen.getByRole('link', { name: /Blake Chen/ }))
    expect(await h1('Blake Chen')).toBeInTheDocument()
    expect(screen.getByText('Builds fictional paddling programs.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /LinkedIn/ })).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByRole('link', { name: /Website/ })).toHaveAttribute('href', 'https://blake.example.org/')
    expect(screen.getByRole('link', { name: 'blake.contact@example.test' })).toHaveAttribute('href', 'mailto:blake.contact@example.test')
    expect(screen.queryByText(/owner-of/)).toBeNull()
    expect(await axeViolations()).toEqual([])
  })

  it('marks the attendee’s own listing and refreshes after they publish', async () => {
    const fake = useFake({ profiles: [ownRow()] })
    const user = userEvent.setup()
    const { router } = renderRoute('/c/oes2027/profile')
    await user.click(await screen.findByRole('checkbox', { name: 'Include my profile in the attendee directory' }))
    await user.click(screen.getByRole('button', { name: 'Include my profile' }))
    await screen.findByText('Your profile is visible to verified conference attendees.')
    await act(() => router.navigate('/c/oes2027/attendees'))
    expect(await screen.findByText('3 attendees')).toBeInTheDocument()
    expect(screen.getByText('(you)')).toBeInTheDocument()
    expect(fake.tables.attendee_directory).toHaveLength(3)
  })

  it('asks guests to sign in and requests nothing private', async () => {
    const fake = useFake({ session: null })
    renderRoute('/c/oes2027/attendees')
    expect(await screen.findByRole('heading', { name: 'Directory available to verified attendees' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(builders(fake, 'attendee_directory')).toHaveLength(0)
    expect(builders(fake, 'attendee_profiles')).toHaveLength(0)
  })

  it.each([
    ['a signed-in account without a matched registration', {}],
    ['an MFA-verified administrator without attendee eligibility', { aal: 'aal2' as const }],
  ])('denies %s', async (_label, extra) => {
    const fake = useFake({
      rpcResult: 'not_matched',
      ...extra,
    })
    if ('aal' in extra) fake.tables.conference_admins = [{ conference_id: 'conf-1', user_id: USER, conferences: { name: 'Fictional' } }]
    renderRoute('/c/oes2027/attendees')
    expect(await screen.findByRole('heading', { name: 'Directory available to verified attendees' })).toBeInTheDocument()
    expect(screen.queryByText('Blake Chen')).toBeNull()
    expect(builders(fake, 'attendee_directory')).toHaveLength(0)
  })

  it('distinguishes an empty directory from a failed load', async () => {
    let failing = true
    useFake({
      directory: [],
      read: (table, result) => (table === 'attendee_directory' && failing ? Promise.resolve({ data: null, error: { message: 'failed' } }) : Promise.resolve(result())),
    })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees')
    expect(await screen.findByText("We couldn't load the attendee directory")).toBeInTheDocument()
    expect(screen.queryByText('No attendees have joined the directory yet')).toBeNull()
    failing = false
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('heading', { name: 'No attendees have joined the directory yet' })).toBeInTheDocument()
  })

  it('shows the same unavailable message for withdrawn, unknown and malformed profile links', async () => {
    const fake = useFake()
    const first = renderRoute(`/c/oes2027/attendees/${ALEX}`)
    expect(await h1('Alex Rivera')).toBeInTheDocument()
    first.unmount()

    // Withdrawn after the list was loaded elsewhere: the route revalidates.
    fake.tables.attendee_directory = fake.tables.attendee_directory.filter((r) => (r as { attendee_profile_id: string }).attendee_profile_id !== ALEX)
    for (const id of [ALEX, fakeUuid(9999), 'not-a-profile']) {
      const view = renderRoute(`/c/oes2027/attendees/${id}`)
      expect(await h1('Profile not available')).toBeInTheDocument()
      expect(screen.getByText('This profile is not available in the attendee directory.')).toBeInTheDocument()
      view.unmount()
    }
  })

  it('hides the directory when the database no longer confirms eligibility', async () => {
    const fake = useFake()
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees')
    await screen.findByText('2 attendees')
    fake.raw.rpc.mockImplementation(async (name: string) => ({ data: name === 'verify_conference_membership' ? 'not_matched' : null, error: null }))
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByRole('heading', { name: 'Directory access is no longer available' })).toBeInTheDocument()
    expect(screen.queryByText('Blake Chen')).toBeNull()
    expect(screen.queryByText('Alex Rivera')).toBeNull()
  })

  it('clears the previous account’s directory immediately on account switch', async () => {
    const fake = useFake()
    renderRoute('/c/oes2027/attendees')
    await screen.findByText('2 attendees')
    let release: () => void = () => {}
    fake.raw.rpc.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ data: 'verified', error: null })
        }),
    )
    act(() => fake.setSession(fakeSession('user-2', 'second@example.test')))
    // Cleared while the new account's access check is still pending.
    await waitFor(() => expect(screen.queryByText('Blake Chen')).toBeNull())
    expect(screen.queryByText('2 attendees')).toBeNull()
    expect(screen.getByText('Loading the attendee directory')).toBeInTheDocument()
    act(() => release())
  })

  it('hides earlier results when a refresh fails and restores them only after a successful retry', async () => {
    const fake = useFake()
    const user = userEvent.setup()
    renderRoute('/c/oes2027/attendees')
    await screen.findByText('2 attendees')
    const working = fake.raw.rpc.getMockImplementation()
    fake.raw.rpc.mockImplementation(async () => {
      throw new Error('offline')
    })
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText("We couldn't refresh the attendee directory")).toBeInTheDocument()
    expect(screen.getByText('Please check your connection and try again.')).toBeInTheDocument()
    expect(screen.queryByText('Blake Chen')).toBeNull()
    expect(screen.queryByText('Alex Rivera')).toBeNull()
    expect(screen.queryByText('2 attendees')).toBeNull()

    // A retry that fails again keeps the listings hidden.
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText("We couldn't refresh the attendee directory")).toBeInTheDocument()
    expect(screen.queryByText('Blake Chen')).toBeNull()

    fake.raw.rpc.mockImplementation(working!)
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('2 attendees')).toBeInTheDocument()
    expect(directoryNames()).toEqual(['Blake Chen', 'Alex Rivera'])
  })

  it('hides an open attendee detail when a refresh fails', async () => {
    const fake = useFake()
    const user = userEvent.setup()
    renderRoute(`/c/oes2027/attendees/${BLAKE}`)
    expect(await h1('Blake Chen')).toBeInTheDocument()
    const working = fake.raw.rpc.getMockImplementation()
    fake.raw.rpc.mockImplementation(async () => {
      throw new Error('offline')
    })
    await act(async () => window.dispatchEvent(new Event('online')))
    expect(await screen.findByText("We couldn't refresh the attendee directory")).toBeInTheDocument()
    expect(screen.queryByText('Blake Chen')).toBeNull()
    expect(screen.queryByText('Example Outfitters')).toBeNull()
    fake.raw.rpc.mockImplementation(working!)
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await h1('Blake Chen')).toBeInTheDocument()
  })
})

describe('revoked attendees', () => {
  it('can withdraw consent and remove their profile, but cannot edit, publish or browse', async () => {
    const fake = useFake({ rpcResult: 'not_matched', profiles: [ownRow({ directory_opt_in: true, public_email: 'casey@example.org', show_public_email: true })] })
    const user = userEvent.setup()
    const { router } = renderRoute('/c/oes2027/profile')
    expect(await screen.findByText('Your conference registration is no longer verified')).toBeInTheDocument()
    expect(screen.getByLabelText('Organization')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull()
    expect(screen.getByRole('checkbox', { name: 'Share my contact email with other verified attendees' })).toBeDisabled()

    const consent = screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' })
    expect(consent).toBeEnabled()
    await user.click(consent)
    await waitFor(() => expect(fake.raw.rpc).toHaveBeenCalledWith('withdraw_directory_consent', { p_conference_id: 'conf-1' }))
    expect(await screen.findByText('Your profile is private.')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' })).toBeDisabled()
    expect(calls(fake, 'attendee_profiles', 'update')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Remove my profile' }))
    await user.click(screen.getByRole('button', { name: 'Remove profile' }))
    await waitFor(() => expect(fake.tables.attendee_profiles).toEqual([]))

    await act(() => router.navigate('/c/oes2027/attendees'))
    expect(await screen.findByRole('heading', { name: 'Directory available to verified attendees' })).toBeInTheDocument()
  })

  it('treats a refused edit as lost eligibility and re-checks access', async () => {
    const fake = useFake({ profiles: [ownRow()], write: (r) => (r.op === 'update' ? Promise.resolve({ data: [], error: null }) : undefined) })
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    await user.type(await screen.findByLabelText('Organization'), ' Two')
    const before = fake.raw.rpc.mock.calls.length
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText("We couldn't save your changes. Please try again.")).toBeInTheDocument()
    await waitFor(() => expect(fake.raw.rpc.mock.calls.length).toBeGreaterThan(before))
  })
})

describe('accessibility', () => {
  it('has no detectable violations on My Profile', async () => {
    useFake({ profiles: [ownRow({ directory_opt_in: true })] })
    renderRoute('/c/oes2027/profile')
    await screen.findByText('Your profile is visible to verified conference attendees.')
    expect(await axeViolations()).toEqual([])
  })
})

describe('directory closure (Phase 012)', () => {
  const close = (fake: Fake, open: boolean) => {
    ;(fake.tables.conferences[0] as Record<string, unknown>).directory_open = open
  }

  it('shows the closed message instead of listings and clears them, then shows consenting attendees after reopening', async () => {
    const fake = useFake()
    close(fake, false)
    renderRoute('/c/oes2027/attendees')
    expect(await screen.findByRole('heading', { name: 'The attendee directory is currently closed for this conference.' })).toBeInTheDocument()
    expect(screen.queryByText('Blake Chen')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to My Profile' })).toBeInTheDocument()
    close(fake, true)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(await screen.findByText('Blake Chen')).toBeInTheDocument()
  })

  it('refuses direct attendee-detail routes while closed', async () => {
    const fake = useFake()
    close(fake, false)
    renderRoute(`/c/oes2027/attendees/${BLAKE}`)
    expect(await screen.findByRole('heading', { name: 'The attendee directory is currently closed for this conference.' })).toBeInTheDocument()
    expect(screen.queryByText('blake.contact@example.test')).not.toBeInTheDocument()
  })

  it('hides listings that were loaded before the directory closed on the next refresh', async () => {
    const fake = useFake()
    renderRoute('/c/oes2027/attendees')
    expect(await screen.findByText('Blake Chen')).toBeInTheDocument()
    close(fake, false)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(await screen.findByRole('heading', { name: 'The attendee directory is currently closed for this conference.' })).toBeInTheDocument()
    expect(screen.queryByText('Blake Chen')).not.toBeInTheDocument()
  })
})
