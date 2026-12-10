import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { myPresentationsCopy, speakerSectionCopy } from '../speaker/copy'
import { createFakeClient, fakeSession, fakeUuid, type FakeOptions, type WriteRequest } from '../test/fakeSupabase'
import { liveTables } from '../test/liveFixtures'
import { axeViolations, renderRoute } from '../test/renderRoute'

// Speaker-attendee identity linking in live mode with synthetic rows. Authorization,
// eligibility and disclosure rules are enforced by the database (supabase/tests/15).
const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('../config/appMode', () => ({ appMode: 'live', sampleDataNotice: true, resolveAppMode: () => 'live' }))
vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => state.client,
  getPublicSupabaseClient: () => state.client,
  isSupabaseConfigured: () => Boolean(state.client),
}))

const USER = 'user-1'
const OWN = fakeUuid(9300)
const ownRow = (extra: Record<string, unknown> = {}) => ({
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
  ...extra,
})
const listing = (id: string, first: string, extra: Record<string, unknown> = {}) => ({
  attendee_profile_id: id,
  conference_id: 'conf-1',
  user_id: `owner-of-${first}`,
  first_name: first,
  last_name: 'Example',
  organization: null,
  professional_title: null,
  biography: null,
  interests: [],
  photo_url: null,
  website_url: null,
  linkedin_url: null,
  public_email: null,
  speaker_id: null,
  updated_at: '2026-12-05T00:00:00Z',
  ...extra,
})

type Link = { speaker_id: string | null; published: boolean; directory_disclosure: boolean } | null

function attendee(link: Link, options: FakeOptions & { extra?: Record<string, unknown[]>; directory?: unknown[] } = {}) {
  const writes: WriteRequest[] = []
  const rpcCalls: Array<[string, Record<string, unknown>]> = []
  const { extra, directory, ...rest } = options
  const fake = createFakeClient({
    session: fakeSession(USER, 'casey.private@example.test'),
    rpcResult: 'verified',
    tables: {
      ...liveTables,
      attendee_profiles: [ownRow()],
      attendee_directory: directory ?? [],
      agenda_entries: [],
      ...extra,
    },
    write: (request) => {
      writes.push(request)
      return undefined
    },
    rpc: (name, args) => {
      rpcCalls.push([name, args])
      if (name === 'my_speaker_link') return Promise.resolve({ data: link, error: null })
      if (name === 'set_speaker_directory_disclosure') return Promise.resolve({ data: null, error: null })
      return undefined
    },
    ...rest,
  })
  state.client = fake.client
  return { fake, writes, rpcCalls }
}

const linked: Link = { speaker_id: 'spk-1', published: true, directory_disclosure: false }

beforeEach(() => {
  state.client = null
})

describe('My Presentations', () => {
  it('lists the linked speaker’s published sessions, including canceled ones with their status', async () => {
    const canceled = { ...(liveTables.sessions[1] as object), id: 'ses-3', title: 'Canceled talk', schedule_status: 'canceled', notice: 'This session will not take place.' }
    attendee(linked, {
      extra: {
        sessions: [...liveTables.sessions, canceled],
        session_speakers: [...liveTables.session_speakers, { ...(liveTables.session_speakers[0] as object), session_id: 'ses-3' }],
      },
    })
    renderRoute('/c/oes2027/my-presentations')
    expect(await screen.findByRole('heading', { level: 1, name: myPresentationsCopy.title })).toBeInTheDocument()
    expect(await screen.findByText('The Future of the Outdoor Economy (live)')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Sunrise Paddle' })).toBeNull()
    const card = screen.getByText('Canceled talk').closest('li')!
    expect(within(card).getAllByText(/Canceled/).length).toBeGreaterThan(1)
    expect(await axeViolations()).toEqual([])
  })

  it('explains when no speaker profile is linked', async () => {
    attendee(null)
    renderRoute('/c/oes2027/my-presentations')
    expect(await screen.findByText(myPresentationsCopy.notSpeakerTitle)).toBeInTheDocument()
  })

  it('explains when the speaker profile is not published', async () => {
    attendee({ speaker_id: null, published: false, directory_disclosure: false })
    renderRoute('/c/oes2027/my-presentations')
    expect(await screen.findByText(myPresentationsCopy.unpublishedTitle)).toBeInTheDocument()
  })

  it('appears in More only for linked attendees', async () => {
    attendee(linked)
    renderRoute('/c/oes2027/more')
    expect(await screen.findByRole('link', { name: /My Presentations/ })).toHaveAttribute('href', '/c/oes2027/my-presentations')
  })
})

describe('speaker section of My profile', () => {
  it('copies chosen speaker details into the unsaved draft only', async () => {
    const { writes, rpcCalls } = attendee(linked)
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    expect(await screen.findByRole('heading', { name: speakerSectionCopy.heading })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Use speaker information in my attendee profile' }))
    const dialog = await screen.findByRole('dialog')
    // Fields that would replace what the attendee entered start unselected.
    expect(within(dialog).getByRole('checkbox', { name: /First name/ })).not.toBeChecked()
    expect(within(dialog).getByRole('checkbox', { name: /Organization/ })).toBeChecked()
    await user.click(within(dialog).getByRole('button', { name: 'Copy selected' }))
    expect(screen.getByLabelText('Organization')).toHaveValue('Example Collaborative')
    expect(screen.getByLabelText(/^First name/)).toHaveValue('Casey')
    expect(writes).toEqual([])
    expect(rpcCalls.map(([name]) => name)).not.toContain('set_speaker_directory_disclosure')
  })

  it('turns directory speaker identification on through the database', async () => {
    const { rpcCalls } = attendee(linked)
    const user = userEvent.setup()
    renderRoute('/c/oes2027/profile')
    const box = await screen.findByRole('checkbox', { name: speakerSectionCopy.disclosureLabel })
    expect(box).not.toBeChecked()
    await user.click(box)
    expect(await screen.findByText('Other verified attendees now see that you are a speaker.')).toBeInTheDocument()
    expect(rpcCalls).toContainEqual(['set_speaker_directory_disclosure', { p_conference_id: 'conf-1', p_enabled: true }])
  })

  it('is not shown to attendees without a link', async () => {
    attendee(null)
    renderRoute('/c/oes2027/profile')
    await screen.findByLabelText(/^First name/)
    expect(screen.queryByRole('heading', { name: speakerSectionCopy.heading })).toBeNull()
  })
})

describe('attendee directory', () => {
  it('marks only listings the database identifies as speakers', async () => {
    attendee(null, { directory: [listing(fakeUuid(9301), 'Avery', { speaker_id: 'spk-1' }), listing(fakeUuid(9302), 'Blair')] })
    renderRoute('/c/oes2027/attendees')
    const avery = (await screen.findByText('Avery Example')).closest('li')!
    expect(within(avery).getByText('Speaker')).toBeInTheDocument()
    const blair = screen.getByText('Blair Example').closest('li')!
    expect(within(blair).queryByText('Speaker')).toBeNull()
  })
})

describe('administration', () => {
  const adminRows = [{ conference_id: 'conf-1', conferences: { id: 'conf-1', slug: 'oes2027', name: 'Outdoor Economy Summit 2027', status: 'published' } }]
  function admin(links: unknown[]) {
    const calls: Array<[string, Record<string, unknown>]> = []
    const fake = createFakeClient({
      session: fakeSession('admin-1', 'organizer@example.test'),
      aal: 'aal2',
      tables: { ...liveTables, conference_admins: adminRows, conference_registrants: [], conference_memberships: [], audit_log: [] },
      rpc: (name, args) => {
        calls.push([name, args])
        if (name === 'admin_list_speaker_links') return Promise.resolve({ data: links, error: null })
        if (name === 'admin_find_speaker_link_candidates')
          return Promise.resolve({
            data: [
              { registrant_id: 'reg-1', name: 'Avery Example', email: 'avery@example.test', linked_speaker_id: null },
              { registrant_id: 'reg-2', name: 'Avery Other', email: 'avery.other@example.test', linked_speaker_id: 'spk-9' },
            ],
            error: null,
          })
        if (name === 'admin_link_speaker' || name === 'admin_unlink_speaker') return Promise.resolve({ data: null, error: null })
        return undefined
      },
    })
    state.client = fake.client
    return calls
  }

  async function openSpeaker(user: ReturnType<typeof userEvent.setup>) {
    renderRoute('/admin/c/oes2027/speakers')
    await user.click(await screen.findByRole('button', { name: /Edit\s+Morgan Reed/ }))
    return screen.findByRole('heading', { name: 'Linked attendee account' })
  }

  it('links a speaker to an attendee the organizer chooses and confirms', async () => {
    const calls = admin([])
    const user = userEvent.setup()
    await openSpeaker(user)
    await user.type(await screen.findByLabelText(/Find a verified attendee/), 'Avery')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(await screen.findByText('2 matches')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Link\s+Avery Other/ })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /Link\s+Avery Example/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Link this account to the speaker?' })
    expect(calls.map(([n]) => n)).not.toContain('admin_link_speaker')
    await user.click(within(dialog).getByRole('button', { name: 'Link account' }))
    await waitFor(() =>
      expect(calls).toContainEqual(['admin_link_speaker', { p_conference_id: 'conf-1', p_speaker_id: 'spk-1', p_registrant_id: 'reg-1' }]),
    )
    expect(calls).toContainEqual(['admin_find_speaker_link_candidates', { p_conference_id: 'conf-1', p_search: 'Avery' }])
  })

  it('removes a link only after confirmation, guarding against concurrent changes', async () => {
    const linkedAt = '2026-12-10T01:00:00Z'
    const calls = admin([{ speaker_id: 'spk-1', linked_at: linkedAt, registrant_id: 'reg-1', name: 'Avery Example', email: 'avery@example.test', eligible: true }])
    const user = userEvent.setup()
    await openSpeaker(user)
    expect(await screen.findByText('Verified attendee')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove link' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove the linked account?' })
    expect(await axeViolations()).toEqual([])
    await user.click(within(dialog).getByRole('button', { name: 'Remove link' }))
    await waitFor(() => expect(calls).toContainEqual(['admin_unlink_speaker', { p_conference_id: 'conf-1', p_speaker_id: 'spk-1', p_linked_at: linkedAt }]))
  })
})
