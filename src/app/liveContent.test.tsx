import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeClient, fakeSession } from '../test/fakeSupabase'
import { liveConferenceRow, liveTables } from '../test/liveFixtures'
import { axeViolations, renderRoute } from '../test/renderRoute'

// Live announcements, resources, help and navigation with synthetic database rows.
const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('../config/appMode', () => ({ appMode: 'live', sampleDataNotice: true, resolveAppMode: () => 'live' }))
vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => state.client,
  isSupabaseConfigured: () => Boolean(state.client),
}))

const ts = '2026-12-01T00:00:00Z'
const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString()
const announcement = (id: string, overrides: Record<string, unknown>) => ({
  id,
  conference_id: 'conf-1',
  title: id,
  message: `Message for ${id}.`,
  priority: 'information',
  status: 'published',
  published_at: hours(-1),
  expires_at: null,
  created_at: ts,
  updated_at: ts,
  ...overrides,
})
const resource = (id: string, overrides: Record<string, unknown>) => ({
  id,
  conference_id: 'conf-1',
  title: id,
  description: null,
  kind: 'external_link',
  url: null,
  status: 'published',
  availability_status: 'coming_soon',
  display_order: 1,
  created_at: ts,
  updated_at: ts,
  ...overrides,
})

function useFake(tables: Record<string, unknown[]> = {}, session: ReturnType<typeof fakeSession> | null = null) {
  const fake = createFakeClient({ session, rpcResult: 'verified', tables: { ...liveTables, ...tables } })
  state.client = fake.client
  return fake
}

beforeEach(() => {
  state.client = null
})

describe('announcements', () => {
  const rows = [
    announcement('Older update', { priority: 'update', published_at: hours(-30) }),
    announcement('Newest information', { published_at: hours(-1) }),
    announcement('Future notice', { published_at: hours(5) }),
    announcement('Expired notice', { published_at: hours(-50), expires_at: hours(-2) }),
    announcement('Draft notice', { status: 'draft', published_at: hours(-3) }),
  ]

  it('lists current published announcements newest first with text priority labels and conference-time timestamps', async () => {
    const fake = useFake({ announcements: rows })
    renderRoute('/c/oes2027/announcements')
    await screen.findByRole('heading', { level: 2, name: 'Newest information' })
    const list = within(screen.getByRole('main')).getAllByRole('list')[0]
    const titles = within(list).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titles).toEqual(['Newest information', 'Older update'])
    expect(within(list).getByText('Information')).toBeInTheDocument()
    expect(within(list).getByText('Update')).toBeInTheDocument()
    for (const hidden of ['Future notice', 'Expired notice', 'Draft notice']) expect(screen.queryByText(hidden)).toBeNull()
    const time = within(list).getAllByText(/\d{4}/)[0].closest('time')!
    expect(time.textContent).toBe(
      new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(
        new Date(time.getAttribute('datetime')!),
      ),
    )
    // Only published rows that are current at request time are requested, also for administrators.
    const query = fake.raw.from.mock.results[fake.raw.from.mock.calls.findIndex((c) => c[0] === 'announcements')].value
    expect(query.eq).toHaveBeenCalledWith('status', 'published')
    expect(query.lte).toHaveBeenCalledWith('published_at', expect.any(String))
    expect(screen.getByRole('button', { name: /Refresh/ })).toBeInTheDocument()
  })

  it('opens current announcements by route and hides future, expired and draft ones there too', async () => {
    useFake({ announcements: rows })
    const view = renderRoute('/c/oes2027/announcements/Newest information')
    expect(await screen.findByRole('heading', { level: 1, name: 'Newest information' })).toBeInTheDocument()
    expect(screen.getByText(/^Published /)).toBeInTheDocument()
    view.unmount()
    for (const id of ['Future notice', 'Expired notice', 'Draft notice']) {
      const v = renderRoute(`/c/oes2027/announcements/${id}`)
      expect(await screen.findByRole('heading', { level: 1, name: 'Announcement not found' })).toBeInTheDocument()
      v.unmount()
    }
  })

  it('shows urgent notices prominently on Home without overwhelming it', async () => {
    useFake({
      announcements: [
        announcement('Urgent one', { priority: 'urgent', published_at: hours(-1) }),
        announcement('Urgent two', { priority: 'urgent', published_at: hours(-2) }),
        announcement('Urgent three', { priority: 'urgent', published_at: hours(-3) }),
        announcement('Urgent expired', { priority: 'urgent', published_at: hours(-4), expires_at: hours(-1) }),
      ],
    })
    renderRoute('/c/oes2027')
    const region = await screen.findByRole('region', { name: 'Urgent announcements' })
    expect(within(region).getAllByText('Urgent')).toHaveLength(2)
    expect(within(region).getByText('Urgent one')).toBeInTheDocument()
    expect(within(region).getByText('Urgent two')).toBeInTheDocument()
    expect(within(region).queryByText('Urgent three')).toBeNull()
    expect(within(region).getByRole('link', { name: 'View all 3 urgent announcements' })).toHaveAttribute('href', '/c/oes2027/announcements')
    expect(within(region).getByText(/not an emergency alert service/)).toBeInTheDocument()
    expect(screen.queryByText('Urgent expired')).toBeNull()
  })

  it('shows a single urgent notice without a "view all" link', async () => {
    useFake({ announcements: [announcement('Only urgent', { priority: 'urgent' })] })
    renderRoute('/c/oes2027')
    const region = await screen.findByRole('region', { name: 'Urgent announcements' })
    expect(within(region).getByText('Only urgent')).toBeInTheDocument()
    expect(within(region).queryByRole('link', { name: /View all/ })).toBeNull()
  })
})

describe('resources', () => {
  const rows = [
    resource('Field guide', { kind: 'external_link', availability_status: 'available', url: 'https://guide.example.test/', display_order: 1 }),
    resource('Program PDF', { kind: 'document', availability_status: 'available', url: 'https://files.example.test/program.pdf', display_order: 2 }),
    resource('Feedback form', { kind: 'evaluation', availability_status: 'available', url: 'https://forms.example.test/eval', display_order: 3 }),
    resource('Recordings', { kind: 'other', description: 'Shared after the conference.', display_order: 4 }),
    resource('Unsafe link', { availability_status: 'available', url: 'javascript:alert(1)', display_order: 5 }),
    resource('Stored document', { kind: 'document', availability_status: 'available', url: null, display_order: 6 }),
    resource('Draft resource', { status: 'draft', availability_status: 'available', url: 'https://draft.example.test/', display_order: 7 }),
  ]

  it('labels each kind and availability and links only valid destinations', async () => {
    const fake = useFake({ resources: rows })
    renderRoute('/c/oes2027/resources')
    await screen.findByRole('heading', { level: 2, name: 'Field guide' })
    const card = (title: string) => screen.getByRole('heading', { level: 2, name: title }).closest('li')!

    const link = within(card('Field guide')).getByRole('link', { name: /Open link: Field guide/ })
    expect(link).toHaveAttribute('href', 'https://guide.example.test/')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(within(card('Field guide')).getByText('Link')).toBeInTheDocument()
    expect(within(card('Program PDF')).getByRole('link', { name: /Open document: Program PDF/ })).toHaveAttribute('href', 'https://files.example.test/program.pdf')
    expect(within(card('Program PDF')).getByText('Document')).toBeInTheDocument()
    expect(within(card('Feedback form')).getByText('Conference evaluation')).toBeInTheDocument()
    expect(within(card('Feedback form')).getByRole('link', { name: /Open evaluation/ })).toBeInTheDocument()

    expect(within(card('Recordings')).getByText('Coming soon')).toBeInTheDocument()
    expect(within(card('Recordings')).getByText('Shared after the conference.')).toBeInTheDocument()
    expect(within(card('Recordings')).queryByRole('link')).toBeNull()
    expect(within(card('Unsafe link')).queryByRole('link')).toBeNull()
    expect(within(card('Unsafe link')).getByText('Not available online yet')).toBeInTheDocument()
    expect(within(card('Stored document')).queryByRole('link')).toBeNull()
    expect(screen.queryByText('Draft resource')).toBeNull()

    const query = fake.raw.from.mock.results[fake.raw.from.mock.calls.findIndex((c) => c[0] === 'resources')].value
    expect(query.select.mock.calls[0][0]).not.toMatch(/storage_path/)
    expect(document.body.innerHTML).not.toMatch(/javascript:/)
  })

  it('shows the configured conference evaluation link, and nothing when it is not configured', async () => {
    useFake({ conferences: [{ ...liveConferenceRow, evaluation_url: 'https://evaluation.example.test/oes' }], resources: [] })
    const view = renderRoute('/c/oes2027/resources')
    expect(await screen.findByRole('link', { name: /Open the conference evaluation/ })).toHaveAttribute('href', 'https://evaluation.example.test/oes')
    view.unmount()
    useFake({ resources: [] })
    renderRoute('/c/oes2027/resources')
    expect(await screen.findByRole('heading', { name: 'Resources coming soon' })).toBeInTheDocument()
    expect(screen.queryByText('Conference evaluation')).toBeNull()
  })
})

describe('help and navigation', () => {
  it('explains the implemented features and shows organizer contact details only when configured', async () => {
    useFake()
    const view = renderRoute('/c/oes2027/help')
    expect(await screen.findByRole('heading', { level: 1, name: 'Help' })).toBeInTheDocument()
    for (const heading of [
      'Signing in',
      "If we can't match your registration",
      'My Agenda',
      'Profiles and the attendee directory',
      'Keeping information up to date',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name: heading })).toBeInTheDocument()
    }
    expect(screen.getByText(/six-digit verification code/)).toBeInTheDocument()
    expect(screen.getByText(/Downloaded calendar events do not update automatically/)).toBeInTheDocument()
    expect(screen.getByText(/If you change or remove your contact email, sharing turns off/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Contact the conference organizers' })).toBeNull()
    expect(screen.queryByText(/prototype/i)).toBeNull()
    expect(screen.queryByText(/@/)).toBeNull()
    view.unmount()

    useFake({ conferences: [{ ...liveConferenceRow, contact_name: 'Example Organizers', contact_email: 'info@example.test' }] })
    renderRoute('/c/oes2027/help')
    const contact = await screen.findByRole('region', { name: 'Contact the conference organizers' })
    expect(within(contact).getByRole('link', { name: 'info@example.test' })).toHaveAttribute('href', 'mailto:info@example.test')
  })

  it('leads every More entry to a working page', async () => {
    useFake()
    const user = userEvent.setup()
    const { router } = renderRoute('/c/oes2027/more')
    await screen.findByRole('heading', { level: 1, name: 'More' })
    const main = screen.getByRole('main')
    const targets = within(main)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href')!)
      .filter((href) => href.startsWith('/c/oes2027/'))
    expect(targets.length).toBeGreaterThanOrEqual(8)
    for (const href of targets) {
      await waitFor(() => router.navigate(href))
      const h1 = await screen.findByRole('heading', { level: 1 })
      expect(h1.textContent).not.toMatch(/not found/i)
    }
    await user.click(screen.getAllByRole('link', { name: 'Schedule' })[0])
    expect(await screen.findByRole('heading', { level: 1, name: 'Schedule' })).toBeInTheDocument()
  })

  it('shows the privacy notice from the organizers\' "Privacy" information item, linked from Help', async () => {
    const privacy = {
      ...(liveTables.information_items[0] as Record<string, unknown>),
      id: 'info-privacy',
      title: 'Privacy notice',
      category: ' Privacy ',
      content: 'What we collect.\nYour email address.\n\nWho can see it.',
      is_pending: false,
      display_order: 9,
    }
    useFake({ information_items: [...liveTables.information_items, privacy] })
    const user = userEvent.setup()
    const view = renderRoute('/c/oes2027/help')
    await screen.findByRole('heading', { level: 1, name: 'Help' })
    await user.click(screen.getByRole('link', { name: 'Privacy' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy notice' })).toBeInTheDocument()
    const notice = screen.getByRole('region', { name: 'Privacy notice' })
    expect(within(notice).getAllByText(/./, { selector: 'p' })).toHaveLength(2)
    expect(within(notice).getByText(/Your email address/)).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
    view.unmount()

    renderRoute('/c/oes2027/info')
    await screen.findByRole('heading', { level: 2, name: 'Parking' })
    expect(screen.queryByRole('heading', { name: 'Privacy notice' })).toBeNull()
  })

  it('says the privacy notice is coming when none is published', async () => {
    useFake()
    renderRoute('/c/oes2027/privacy')
    expect(await screen.findByRole('heading', { name: 'Privacy notice coming soon' })).toBeInTheDocument()
  })

  it('has no accessibility violations on announcements, resources and help', async () => {
    useFake({
      announcements: [announcement('Urgent one', { priority: 'urgent' })],
      resources: [resource('Field guide', { availability_status: 'available', url: 'https://guide.example.test/' })],
    }, fakeSession('user-1', 'attendee@example.test'))
    for (const path of ['/c/oes2027', '/c/oes2027/announcements', '/c/oes2027/resources', '/c/oes2027/help']) {
      const view = renderRoute(path)
      await screen.findByRole('heading', { level: 1 })
      expect(await axeViolations()).toEqual([])
      view.unmount()
    }
  })
})
