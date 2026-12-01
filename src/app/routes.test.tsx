import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { attendeeNavItems } from '../config/navigation'
import { DesignPreviewApp } from '../pages/dev/DesignPreviewPage'
import { axeViolations, renderRoute, signInDemo } from '../test/renderRoute'

const base = '/c/oes2027'
const h1 = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })

function bottomNav() {
  const navs = screen.getAllByRole('navigation', { name: 'Primary' })
  return navs[navs.length - 1]
}

describe('routing', () => {
  it('redirects the root to the demonstration conference', async () => {
    const { router } = renderRoute('/')
    expect(router.state.location.pathname).toBe(base)
    expect(await h1('Outdoor Economy Summit 2027')).toBeInTheDocument()
  })

  it.each([
    ['/schedule', `${base}/schedule`],
    ['/agenda', `${base}/my-agenda`],
    ['/attendees', `${base}/attendees`],
    ['/more', `${base}/more`],
  ])('redirects legacy path %s', (from, to) => {
    const { router } = renderRoute(from)
    expect(router.state.location.pathname).toBe(to)
  })

  it('shows a not-found state for unknown conference slugs, without the attendee shell', async () => {
    renderRoute('/c/unknown-conference')
    expect(await h1('Conference not found')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument()
  })

  it('shows a not-found page for unknown pages inside a conference', async () => {
    renderRoute(`${base}/nope`)
    expect(await h1('Page not found')).toBeInTheDocument()
    expect(screen.getAllByRole('navigation', { name: 'Primary' }).length).toBeGreaterThan(0)
  })

  it.each([
    [`${base}/sessions/does-not-exist`, 'Session not found'],
    [`${base}/speakers/does-not-exist`, 'Speaker not found'],
    [`${base}/venues/does-not-exist`, 'Venue not found'],
    [`${base}/announcements/does-not-exist`, 'Announcement not found'],
  ])('handles invalid entity id %s', async (path, heading) => {
    renderRoute(path)
    expect(await h1(heading)).toBeInTheDocument()
  })

  it('shows a not-found page for unknown top-level paths', async () => {
    renderRoute('/nowhere')
    expect(await h1('Page not found')).toBeInTheDocument()
  })
})

describe('attendee navigation', () => {
  it('lists the five primary destinations in order with visible labels', async () => {
    renderRoute(base)
    await h1('Outdoor Economy Summit 2027')
    expect(attendeeNavItems.map((item) => item.label)).toEqual(['Home', 'Schedule', 'My Agenda', 'Attendees', 'More'])
    const links = within(bottomNav()).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Home', 'Schedule', 'My Agenda', 'Attendees', 'More'])
  })

  it.each(['Schedule', 'My Agenda', 'Attendees', 'More'])('navigates to %s and marks it current', async (label) => {
    const user = userEvent.setup()
    renderRoute(base)
    await h1('Outdoor Economy Summit 2027')
    const link = within(bottomNav()).getByRole('link', { name: label })
    await user.click(link)
    expect(await h1(label)).toBeInTheDocument()
    expect(link).toHaveAttribute('aria-current', 'page')
  })

  it('offers a Menu button alternative for enlarged text', async () => {
    const user = userEvent.setup()
    renderRoute(`${base}/schedule`)
    await h1('Schedule')
    await user.click(within(bottomNav()).getByRole('button', { name: /Menu/ }))
    const dialog = screen.getByRole('dialog', { name: 'Menu' })
    expect(within(dialog).getAllByRole('link').map((l) => l.textContent)).toEqual([
      'Home',
      'Schedule',
      'My Agenda',
      'Attendees',
      'More',
    ])
  })

  it('More page links to every section', async () => {
    renderRoute(`${base}/more`)
    await h1('More')
    for (const label of ['Speakers', 'Venues and maps', 'Announcements', 'Conference information', 'Sponsors and partners', 'Resources', 'My profile', 'Help']) {
      expect(within(screen.getByRole('main')).getByRole('link', { name: new RegExp(label) })).toBeInTheDocument()
    }
  })
})

describe('prototype safety', () => {
  it('shows the persistent prototype indicator', async () => {
    renderRoute(`${base}/schedule`)
    await h1('Schedule')
    expect(screen.getByText('Prototype preview · Sample conference content')).toBeInTheDocument()
  })

  it('keeps official details separate from illustrative sample dates', async () => {
    renderRoute(base)
    await h1('Outdoor Economy Summit 2027')
    expect(screen.getByText('Illustrative prototype dates')).toBeInTheDocument()
    expect(screen.getByText('Dates to be announced')).toBeInTheDocument()
    expect(screen.getByText('Registration link coming soon')).toBeInTheDocument()
    const hrefs = Array.from(document.querySelectorAll('a')).map((a) => a.getAttribute('href') ?? '')
    expect(hrefs.every((href) => href.startsWith('/') || href.startsWith('#'))).toBe(true)
  })
})

describe('admin placeholder', () => {
  it('is separate from attendee navigation and exposes no functionality', () => {
    renderRoute('/admin')
    expect(screen.getByRole('heading', { level: 1, name: 'Administration' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('is not linked from attendee pages', async () => {
    renderRoute(base)
    await h1('Outdoor Economy Summit 2027')
    const hrefs = Array.from(document.querySelectorAll('a')).map((a) => a.getAttribute('href'))
    expect(hrefs.some((href) => href?.startsWith('/admin'))).toBe(false)
  })
})

describe('design system preview', () => {
  it('renders with navigation states', async () => {
    render(<DesignPreviewApp />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Design system preview' })).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })

  it('is not part of the application routes', async () => {
    renderRoute('/dev/design')
    expect(await h1('Page not found')).toBeInTheDocument()
  })
})

describe('automated accessibility checks (axe-core in jsdom)', () => {
  it.each([
    [base, 'Outdoor Economy Summit 2027'],
    [`${base}/schedule`, 'Schedule'],
    [`${base}/sessions/s-d1-keynote`, 'The Future of the Outdoor Economy'],
    [`${base}/my-agenda`, 'My Agenda'],
    [`${base}/attendees`, 'Attendees'],
    [`${base}/more`, 'More'],
    [`${base}/speakers/spk-alex-rivera`, 'Alex Rivera'],
    [`${base}/venues/ven-outdoor`, 'Outdoor Learning Site'],
    [`${base}/info`, 'Conference information'],
    [`${base}/sponsors`, 'Sponsors and partners'],
    [`${base}/resources`, 'Resources'],
    [`${base}/help`, 'Help'],
  ])('%s (guest) has no detectable violations', async (path, heading) => {
    renderRoute(path)
    await h1(heading)
    expect(await axeViolations()).toEqual([])
  })

  it.each([
    [`${base}/attendees`, 'Attendees'],
    [`${base}/profile`, 'My profile'],
    [`${base}/attendees/att-riley-bennett`, 'Riley Bennett'],
  ])('%s (demo attendee) has no detectable violations', async (path, heading) => {
    signInDemo()
    renderRoute(path)
    await h1(heading)
    await screen.findAllByRole('status')
    expect(await axeViolations()).toEqual([])
  })
})
