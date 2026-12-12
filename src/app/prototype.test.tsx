import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { DEMO_USER } from '../prototype/prototypeConfig'
import { addAgendaEntry, demoSessionKey, loadAgendaEntries } from '../state/agendaStorage'
import { setStoredValue } from '../state/localStore'
import { axeViolations, previewTime, renderRoute, signInDemo } from '../test/renderRoute'

const base = '/c/oes2027'
const conferenceId = 'mock-oes2027'
const h1 = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })
const sessionLinks = () =>
  within(screen.getByRole('tabpanel'))
    .getAllByRole('link')
    .map((a) => a.textContent)

describe('schedule', () => {
  it('shows the first day by default and switches days', async () => {
    const user = userEvent.setup()
    renderRoute(`${base}/schedule`)
    await h1('Schedule')
    expect(screen.getByRole('heading', { level: 2, name: /Day 1: Tuesday, October 5/ })).toBeInTheDocument()
    expect(screen.getAllByRole('tab')).toHaveLength(3)
    await user.click(screen.getByRole('tab', { name: /Day 2.*Wed, Oct 6/ }))
    expect(screen.getByRole('heading', { level: 2, name: /Day 2: Wednesday, October 6/ })).toBeInTheDocument()
    expect(sessionLinks()).toContain('Trail Systems as Community Assets')
    expect(sessionLinks()).not.toContain('The Future of the Outdoor Economy')
  })

  it('groups concurrent sessions that share a start time', async () => {
    renderRoute(`${base}/schedule`)
    await h1('Schedule')
    const group = screen.getByRole('heading', { level: 3, name: /10:30 AM\s*3 concurrent sessions/ })
    const list = group.closest('li')!
    expect(within(list).getAllByRole('article')).toHaveLength(3)
    // Chronological order across groups.
    const times = screen.getAllByRole('heading', { level: 3 }).map((h) => h.querySelector('time')?.textContent)
    expect(times.slice(0, 4)).toEqual(['8:00 AM', '9:00 AM', '9:30 AM', '10:15 AM'])
  })

  it('searches title, description, speaker and location within the selected day', async () => {
    const user = userEvent.setup()
    renderRoute(`${base}/schedule`)
    await h1('Schedule')
    const search = screen.getByRole('searchbox', { name: 'Search sessions' })
    await user.type(search, 'Jordan Ellis')
    expect(sessionLinks()).toEqual(['Expanding Equitable Access to the Outdoors', 'Community Collaboration Lab'])
    await user.clear(search)
    await user.type(search, 'reception area')
    expect(sessionLinks()).toEqual(['Welcome Networking Reception'])
    await user.clear(search)
    await user.type(search, 'refreshments')
    expect(sessionLinks()).toEqual(['Registration and Morning Coffee'])
  })

  it('filters by track and session type, combines filters and clears them', async () => {
    const user = userEvent.setup()
    renderRoute(`${base}/schedule`)
    await h1('Schedule')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Track' }), 'Workforce Development')
    expect(sessionLinks()).toEqual(['The Outdoor Industry Workforce'])
    await user.selectOptions(screen.getByRole('combobox', { name: 'Session type' }), 'Keynote')
    expect(screen.getByRole('heading', { name: 'No sessions match your filters' })).toBeInTheDocument()
    await user.click(within(screen.getByRole('tabpanel')).getByRole('button', { name: 'Clear filters' }))
    expect(sessionLinks()).toHaveLength(13)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Session type' }), 'Keynote')
    expect(sessionLinks()).toEqual(['The Future of the Outdoor Economy'])
  })

  it('keeps day and filters when returning from session details', async () => {
    const user = userEvent.setup()
    const { router } = renderRoute(`${base}/schedule?day=d2&track=trk-tour`)
    await h1('Schedule')
    await user.click(screen.getByRole('link', { name: 'Visitor Management and Sustainable Tourism' }))
    await h1('Visitor Management and Sustainable Tourism')
    await user.click(screen.getByRole('link', { name: 'Back to schedule' }))
    await h1('Schedule')
    expect(router.state.location.search).toBe('?day=d2&track=trk-tour')
    expect(sessionLinks()).toEqual(['Visitor Management and Sustainable Tourism'])
  })
})

describe('session details', () => {
  it('shows date, time, type, track, location, speakers, notice and calendar export', async () => {
    renderRoute(`${base}/sessions/s-d2-field`)
    await h1('Outdoor Recreation Field Experience')
    const main = screen.getByRole('main')
    expect(within(main).getByText('Wednesday, October 6, 2027')).toBeInTheDocument()
    expect(within(main).getByText(/1:00 PM to 3:00 PM/)).toBeInTheDocument()
    expect(within(main).getAllByText('Field Experience').length).toBeGreaterThan(0)
    expect(within(main).getAllByText('Outdoor Recreation').length).toBeGreaterThan(0)
    expect(within(main).getByRole('link', { name: 'Outdoor Learning Site' })).toBeInTheDocument()
    expect(within(main).getByRole('link', { name: /Taylor Brooks/ })).toBeInTheDocument()
    expect(within(main).getByText(/participation details will be provided/)).toBeInTheDocument()
    expect(within(main).getByRole('button', { name: /Download calendar file/ })).toBeInTheDocument()
    expect(within(main).getByText(/Calendar exports reflect the schedule at the time of download/)).toBeInTheDocument()
  })

  it('omits empty optional sections', async () => {
    renderRoute(`${base}/sessions/s-d1-break`)
    await h1('Morning Networking Break')
    expect(screen.queryByRole('heading', { name: 'About this session' })).toBeNull()
    expect(screen.queryByRole('heading', { name: /Speaker/ })).toBeNull()
  })
})

describe('personal agenda', () => {
  it('asks guests to sign in, then completes the requested add after demo sign-in', async () => {
    const user = userEvent.setup()
    renderRoute(`${base}/sessions/s-d1-keynote`)
    await h1('The Future of the Outdoor Economy')
    await user.click(screen.getByRole('button', { name: /Add to My Agenda/ }))
    const dialog = screen.getByRole('dialog', { name: 'Sign in to create your personal agenda.' })
    expect(within(dialog).queryByRole('textbox')).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Demo sign-in' }))
    expect(await screen.findByRole('button', { name: /Remove from My Agenda/ })).toBeInTheDocument()
    expect(loadAgendaEntries(conferenceId, DEMO_USER.id).map((e) => e.sessionId)).toEqual(['s-d1-keynote'])
    expect(screen.getByTestId('announcer')).toHaveTextContent('Added The Future of the Outdoor Economy to My Agenda.')
  })

  it('shows guests a sign-in prompt on My Agenda instead of any agenda', async () => {
    addAgendaEntry(conferenceId, DEMO_USER.id, 's-d1-keynote')
    renderRoute(`${base}/my-agenda`)
    await h1('My Agenda')
    expect(screen.getByRole('heading', { name: 'Sign in to create your personal agenda.' })).toBeInTheDocument()
    expect(screen.queryByText('The Future of the Outdoor Economy')).toBeNull()
  })

  it('adds and removes sessions with synchronized controls, chronological grouping and persistence', async () => {
    signInDemo()
    const user = userEvent.setup()
    const first = renderRoute(`${base}/schedule?day=d2`)
    await h1('Schedule')
    await user.click(screen.getByRole('button', { name: /Add to My Agenda: Trail Systems as Community Assets/ }))
    await user.click(screen.getByRole('tab', { name: /Day 1/ }))
    await user.click(screen.getByRole('button', { name: /Add to My Agenda: Welcome Networking Reception/ }))
    await user.click(screen.getByRole('button', { name: /Add to My Agenda: Registration and Morning Coffee/ }))
    first.unmount()

    renderRoute(`${base}/my-agenda`)
    await h1('My Agenda')
    expect(screen.getByText('3 saved sessions. Stored in this browser for the demo account only.')).toBeInTheDocument()
    const dayHeadings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(dayHeadings.slice(0, 2)).toEqual(['Day 1 · Tuesday, October 5', 'Day 2 · Wednesday, October 6'])
    const titles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(titles).toEqual(['Registration and Morning Coffee', 'Welcome Networking Reception', 'Trail Systems as Community Assets'])
    await user.click(screen.getByRole('button', { name: /Remove from My Agenda: Welcome Networking Reception/ }))
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2)
    expect(loadAgendaEntries(conferenceId, DEMO_USER.id)).toHaveLength(2)
  })

  it('isolates agendas by conference and user and hides them after sign-out', async () => {
    addAgendaEntry(conferenceId, DEMO_USER.id, 's-d1-keynote')
    addAgendaEntry(conferenceId, 'other-user', 's-d2-keynote')
    addAgendaEntry('other-conference', DEMO_USER.id, 's-d3-keynote')
    expect(loadAgendaEntries(conferenceId, DEMO_USER.id).map((e) => e.sessionId)).toEqual(['s-d1-keynote'])
    expect(loadAgendaEntries('other-conference', DEMO_USER.id).map((e) => e.sessionId)).toEqual(['s-d3-keynote'])

    signInDemo()
    const user = userEvent.setup()
    renderRoute(`${base}/my-agenda`)
    await h1('My Agenda')
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['The Future of the Outdoor Economy'])

    await user.click(screen.getAllByRole('button', { name: /Account/ })[0])
    await user.click(screen.getByRole('button', { name: 'Sign out of demo' }))
    expect(await screen.findByRole('heading', { name: 'Sign in to create your personal agenda.' })).toBeInTheDocument()
    expect(screen.queryByText('The Future of the Outdoor Economy')).toBeNull()
  })

  it('flags overlapping sessions with the warning text but still allows adding them', async () => {
    signInDemo()
    addAgendaEntry(conferenceId, DEMO_USER.id, 's-d1-resilient')
    const user = userEvent.setup()
    renderRoute(`${base}/sessions/s-d1-access`)
    await h1('Expanding Equitable Access to the Outdoors')
    expect(screen.getByText(/Overlaps with: Building Resilient Outdoor Economies/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Add to My Agenda/ }))
    expect(
      screen.getByText(
        'This session overlaps with another session in your agenda. You can still add it and decide which session to attend later.',
      ),
    ).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Building Resilient Outdoor Economies' })).toBeInTheDocument()
    expect(screen.getByTestId('announcer')).toHaveTextContent('It overlaps with Building Resilient Outdoor Economies')
  })

  it('marks conflicts in My Agenda with text, and not adjacent sessions', async () => {
    signInDemo()
    for (const id of ['s-d1-resilient', 's-d1-access', 's-d1-keynote', 's-d1-break']) addAgendaEntry(conferenceId, DEMO_USER.id, id)
    renderRoute(`${base}/my-agenda`)
    await h1('My Agenda')
    expect(screen.getByText('2 saved sessions overlap')).toBeInTheDocument()
    const items = screen.getAllByRole('listitem').filter((li) => li.querySelector('h3'))
    const overlapText = (title: string) => items.find((li) => li.querySelector('h3')?.textContent === title)!.textContent
    expect(overlapText('Building Resilient Outdoor Economies')).toMatch(/Overlap:/)
    expect(overlapText('Expanding Equitable Access to the Outdoors')).toMatch(/Overlap:/)
    expect(overlapText('The Future of the Outdoor Economy')).not.toMatch(/Overlap:/)
    expect(overlapText('Morning Networking Break')).not.toMatch(/Overlap:/)
    expect(await axeViolations()).toEqual([])
  })
})

describe('attendee directory', () => {
  it('requires a (simulated) verified attendee', async () => {
    renderRoute(`${base}/attendees`)
    await h1('Attendees')
    expect(screen.getByRole('heading', { name: 'Directory available to verified attendees' })).toBeInTheDocument()
    expect(screen.queryByText('Riley Bennett')).toBeNull()
  })

  it('lists only opted-in fictional profiles, alphabetically, with intro and privacy copy', async () => {
    signInDemo()
    renderRoute(`${base}/attendees`)
    await h1('Attendees')
    expect(await screen.findByText('12 attendees')).toBeInTheDocument()
    expect(screen.getByText('Connect with conference participants who have chosen to share their professional profiles.')).toBeInTheDocument()
    expect(screen.getByText('Participation in the directory is optional. You control whether your own profile appears here.')).toBeInTheDocument()
    const names = within(screen.getByRole('main'))
      .getAllByRole('link')
      .map((a) => a.querySelector('.text-card-heading')?.textContent)
      .filter(Boolean)
    expect(names[0]).toBe('Riley Bennett')
    expect(names[names.length - 1]).toBe('Jamie Torres')
    expect(names).not.toContain('Parker Hollis')
    expect(names).not.toContain('Morgan Vale')
    expect(names).not.toContain('Sam Carter')
  })

  it('searches by name, organization, title and interest, with an interest filter', async () => {
    signInDemo()
    const user = userEvent.setup()
    renderRoute(`${base}/attendees`)
    await h1('Attendees')
    await screen.findByText('12 attendees')
    const search = screen.getByRole('searchbox', { name: 'Search attendees' })
    await user.type(search, 'Quinn')
    expect(screen.getByText('1 of 12 attendees match')).toBeInTheDocument()
    await user.clear(search)
    await user.type(search, 'Coastal Trails')
    expect(screen.getByText('Cameron Lee')).toBeInTheDocument()
    await user.clear(search)
    await user.type(search, 'Training Coordinator')
    expect(screen.getByText('Jamie Torres')).toBeInTheDocument()
    await user.clear(search)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Interest' }), 'Trails')
    expect(screen.getByText('2 of 12 attendees match')).toBeInTheDocument()
    await user.type(search, 'zzzz')
    expect(screen.getByRole('heading', { name: 'No matching attendees' })).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0])
    expect(screen.getByText('12 attendees')).toBeInTheDocument()
  })

  it('demonstrates Saved People and private notes in memory only (Phase 015A.1)', async () => {
    signInDemo()
    const user = userEvent.setup()
    renderRoute(`${base}/attendees`)
    await screen.findByText('12 attendees')
    await user.click(await screen.findByRole('button', { name: 'Save Quinn Foster' }, { timeout: 3000 }))
    expect(await screen.findByRole('tab', { name: 'Saved People (1)' }, { timeout: 3000 })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Saved People (1)' }))
    await user.click(screen.getByRole('button', { name: 'Add note: Quinn Foster' }))
    await user.type(screen.getByRole('textbox', { name: 'My private note' }), 'Fictional demo canary')
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    expect(await screen.findByText('You have a private note')).toBeInTheDocument()
    const stored = [...Object.values(localStorage), ...Object.values(sessionStorage)].join(' ')
    expect(stored).not.toMatch(/canary|Quinn/)
  })

  it('never shows non-participating profiles, even by direct link', async () => {
    signInDemo()
    renderRoute(`${base}/attendees/att-parker-hollis`)
    expect(await h1('Profile not available')).toBeInTheDocument()
  })
})

describe('profile and directory consent', () => {
  it('defaults to not listed, and joining or withdrawing takes effect immediately', async () => {
    signInDemo()
    const user = userEvent.setup()
    const { router } = renderRoute(`${base}/profile`)
    await h1('My profile')
    const consent = screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' })
    expect(consent).not.toBeChecked()
    expect(consent).toHaveAccessibleDescription(/You can remove your profile from the directory at any time/)

    await user.click(consent)
    const dialog = screen.getByRole('dialog', { name: 'Include your profile in the attendee directory?' })
    expect(within(dialog).getByText('Professional title')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Include my profile' }))
    expect(screen.getByTestId('announcer')).toHaveTextContent('Your profile is now included in the attendee directory.')
    await act(() => router.navigate(`${base}/attendees/att-demo-sam-carter`))
    expect(await h1('Sam Carter')).toBeInTheDocument()

    await act(() => router.navigate(`${base}/profile`))
    await user.click(await screen.findByRole('checkbox', { name: 'Include my profile in the attendee directory' }))
    await act(() => router.navigate(`${base}/attendees/att-demo-sam-carter`))
    expect(await h1('Profile not available')).toBeInTheDocument()
    await act(() => router.navigate(`${base}/attendees`))
    await screen.findByText('12 attendees')
    expect(within(screen.getByRole('main')).queryByText('Sam Carter')).toBeNull()
  })

  it('edits and persists profile fields, validates input and keeps the contact email behind its own opt-in', async () => {
    signInDemo()
    const user = userEvent.setup()
    const first = renderRoute(`${base}/profile`)
    await h1('My profile')
    const website = screen.getByLabelText('Website URL')
    await user.type(website, 'not a url')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByText('Enter a full web address starting with https://')).toBeInTheDocument()
    await user.clear(website)
    await user.clear(screen.getByLabelText('Professional title'))
    await user.type(screen.getByLabelText('Professional title'), 'Partnerships Lead')
    await user.click(screen.getByRole('button', { name: 'Partnerships' }))
    await user.type(screen.getByLabelText('Add your own interest'), 'River restoration{Enter}')
    await user.type(screen.getByLabelText('Contact email'), 'sam@example.org')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Your profile has been updated.')).toBeInTheDocument()
    const preview = screen.getByRole('region', { name: 'Preview' })
    expect(within(preview).getByText('Partnerships Lead')).toBeInTheDocument()
    expect(within(preview).queryByText('sam@example.org')).toBeNull()
    const emailConsent = screen.getByRole('checkbox', { name: 'Share my contact email with other verified attendees' })
    expect(emailConsent).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' }))
    await user.click(screen.getByRole('button', { name: 'Include my profile' }))
    await user.click(emailConsent)
    expect(within(preview).getByText('sam@example.org')).toBeInTheDocument()
    first.unmount()

    renderRoute(`${base}/profile`)
    await h1('My profile')
    expect(screen.getByLabelText('Professional title')).toHaveValue('Partnerships Lead')
    const selected = screen.getByRole('list', { name: 'Selected interests' })
    expect(within(selected).getAllByRole('button').map((b) => b.textContent)).toEqual(['Partnerships: remove', 'River restoration: remove'])
  })

  it('resets demo data after confirmation', async () => {
    signInDemo()
    addAgendaEntry(conferenceId, DEMO_USER.id, 's-d1-keynote')
    const user = userEvent.setup()
    renderRoute(`${base}/profile`)
    await h1('My profile')
    await user.click(screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' }))
    await user.click(screen.getByRole('button', { name: 'Reset demo data' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Reset demo data?' })).getByRole('button', { name: 'Reset' }))
    expect(screen.getByRole('checkbox', { name: 'Include my profile in the attendee directory' })).not.toBeChecked()
    expect(loadAgendaEntries(conferenceId, DEMO_USER.id)).toEqual([])
  })

  it('asks guests to sign in to manage the profile', async () => {
    renderRoute(`${base}/profile`)
    await h1('My profile')
    expect(screen.getByRole('heading', { name: 'Sign in to manage your profile.' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
})

describe('home conference states (simulated time)', () => {
  it('before: welcome, agenda invitation, announcements and featured speakers', async () => {
    previewTime('before')
    renderRoute(base)
    await h1('Outdoor Economy Summit 2027')
    expect(screen.getByText(/Explore three days of conversations/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Build your personal agenda' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Featured speakers' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Field Experience Information' })).toBeInTheDocument()
    expect(screen.queryByText('Demonstration Schedule Update')).toBeNull()
  })

  it('during: current day, happening now with a limited selection, upcoming sessions', async () => {
    previewTime('day1')
    renderRoute(base)
    await h1('Outdoor Economy Summit 2027')
    expect(screen.getByText(/Today: Day 1 · Tuesday, October 5/)).toBeInTheDocument()
    const now = screen.getByRole('heading', { name: "What's happening now" }).closest('section')!
    expect(within(now).getAllByRole('article')).toHaveLength(3)
    expect(screen.getByRole('heading', { name: 'Coming up next' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Next on your agenda' })).toBeInTheDocument()
    expect(screen.queryByText('Demonstration Schedule Update')).toBeNull()
  })

  it('during day 2: urgent announcement appears prominently and next agenda session shows', async () => {
    previewTime('day2')
    signInDemo()
    addAgendaEntry(conferenceId, DEMO_USER.id, 's-d2-impact')
    renderRoute(base)
    await h1('Outdoor Economy Summit 2027')
    expect(screen.getByRole('heading', { name: 'Urgent announcements' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Demonstration Schedule Update' })).toBeInTheDocument()
    const next = screen.getByRole('heading', { name: 'Next on your agenda' }).closest('section')!
    expect(within(next).getByRole('link', { name: 'Measuring Community Impact' })).toBeInTheDocument()
  })

  it('after: thank you, evaluation placeholder without links, resources and schedule access', async () => {
    previewTime('after')
    renderRoute(base)
    await h1('Outdoor Economy Summit 2027')
    expect(screen.getByRole('heading', { name: 'Thank you for joining us' })).toBeInTheDocument()
    expect(screen.getByText(/evaluation will be available here once it is published/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Conference resources' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Conference schedule' })).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'My Agenda' })).toBeInTheDocument()
  })
})

describe('announcements', () => {
  it('lists published announcements newest first with text priority labels', async () => {
    previewTime('day2')
    renderRoute(`${base}/announcements`)
    await h1('Announcements')
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titles).toEqual([
      'Demonstration Schedule Update',
      'Field Experience Information',
      'Plan Your Conference Experience',
      'Welcome to the Summit',
    ])
    const urgent = screen.getByRole('heading', { level: 2, name: 'Demonstration Schedule Update' }).closest('article')!
    expect(within(urgent).getByText('Urgent')).toBeInTheDocument()
  })

  it('opens a full announcement', async () => {
    renderRoute(`${base}/announcements/ann-plan`)
    expect(await h1('Plan Your Conference Experience')).toBeInTheDocument()
    expect(screen.getByText('Information')).toBeInTheDocument()
  })
})

describe('speakers, venues and sponsors', () => {
  it('speaker details list their sessions from the shared data source', async () => {
    renderRoute(`${base}/speakers/spk-morgan-reed`)
    await h1('Morgan Reed')
    const titles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(titles).toEqual([
      'The Future of the Outdoor Economy',
      'Building Resilient Outdoor Economies',
      'Community Collaboration Lab',
      'Funding Strategies for Outdoor Recreation Projects',
      'Creating an Outdoor Economy Action Plan',
    ])
  })

  it('speaker directory search', async () => {
    const user = userEvent.setup()
    renderRoute(`${base}/speakers`)
    await h1('Speakers')
    await user.type(screen.getByRole('searchbox', { name: 'Search speakers' }), 'tourism')
    expect(screen.getByText('1 speaker')).toBeInTheDocument()
    expect(screen.getByText('Casey Morgan')).toBeInTheDocument()
  })

  it('venue details state that locations are illustrative and list rooms', async () => {
    renderRoute(`${base}/venues/ven-center`)
    await h1('Summit Conference Center')
    expect(screen.getByText(/This location is illustrative/)).toBeInTheDocument()
    expect(screen.getByText('Redwood Room')).toBeInTheDocument()
  })

  it('sponsors and resources are placeholders without links', async () => {
    renderRoute(`${base}/sponsors`)
    await h1('Sponsors and partners')
    expect(screen.getByText('Example Conference Partner')).toBeInTheDocument()
    expect(within(screen.getByRole('main')).queryAllByRole('link').map((l) => l.textContent)).toEqual(['Back to More'])
  })
})

describe('demo account', () => {
  it('signs in and out from the account dialog without requesting personal information', async () => {
    const user = userEvent.setup()
    renderRoute(`${base}/more`)
    await h1('More')
    await user.click(screen.getAllByRole('button', { name: 'Account' })[0])
    const dialog = screen.getByRole('dialog', { name: 'Account' })
    expect(within(dialog).queryByRole('textbox')).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Demo sign-in' }))
    expect(await screen.findByText('Sam Carter (demo account)')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Account: Sam Carter (demo)' }).length).toBeGreaterThan(0)
  })

  it('treats an unknown stored session as a guest', async () => {
    setStoredValue(demoSessionKey, { userId: 'someone-else' })
    renderRoute(`${base}/my-agenda`)
    await h1('My Agenda')
    expect(screen.getByRole('heading', { name: 'Sign in to create your personal agenda.' })).toBeInTheDocument()
  })
})
