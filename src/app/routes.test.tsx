import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { attendeeNavItems } from '../config/navigation'
import { DesignPreviewApp } from '../pages/dev/DesignPreviewPage'
import { axeViolations, renderRoute } from '../test/renderRoute'

const base = '/c/oes2027'

function bottomNav() {
  const navs = screen.getAllByRole('navigation', { name: 'Primary' })
  return navs[navs.length - 1]
}

describe('routing', () => {
  it('redirects the root to the demonstration conference', () => {
    const { router } = renderRoute('/')
    expect(router.state.location.pathname).toBe(base)
    expect(screen.getByRole('heading', { level: 1, name: 'Outdoor Economy Summit 2027' })).toBeInTheDocument()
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

  it('shows a not-found state for unknown conference slugs, without the attendee shell', () => {
    renderRoute('/c/unknown-conference')
    expect(screen.getByRole('heading', { level: 1, name: 'Conference not found' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument()
  })

  it('shows a not-found page for unknown pages inside a conference', () => {
    renderRoute(`${base}/nope`)
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getAllByRole('navigation', { name: 'Primary' }).length).toBeGreaterThan(0)
  })

  it('shows a not-found page for unknown top-level paths', () => {
    renderRoute('/nowhere')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
  })
})

describe('attendee navigation', () => {
  it('lists the five primary destinations in order with visible labels', () => {
    renderRoute(base)
    expect(attendeeNavItems.map((item) => item.label)).toEqual([
      'Home',
      'Schedule',
      'My Agenda',
      'Attendees',
      'More',
    ])
    const links = within(bottomNav()).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Home', 'Schedule', 'My Agenda', 'Attendees', 'More'])
  })

  it.each([
    ['Schedule', 'Schedule'],
    ['My Agenda', 'My Agenda'],
    ['Attendees', 'Attendees'],
    ['More', 'More'],
  ])('navigates to %s and marks it current', async (label, heading) => {
    const user = userEvent.setup()
    renderRoute(base)
    const link = within(bottomNav()).getByRole('link', { name: label })
    await user.click(link)
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(link).toHaveAttribute('aria-current', 'page')
    expect(within(bottomNav()).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('My Agenda empty state links to the schedule', async () => {
    const user = userEvent.setup()
    renderRoute(`${base}/my-agenda`)
    expect(screen.getByRole('heading', { name: 'Your summit, your schedule.' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Explore schedule' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Schedule' })).toBeInTheDocument()
  })
})

describe('placeholder honesty', () => {
  it('does not render unknown official details or broken links on Home', () => {
    renderRoute(base)
    expect(screen.getByText('Dates to be announced')).toBeInTheDocument()
    expect(screen.getByText('Registration link coming soon')).toBeInTheDocument()
    const hrefs = Array.from(document.querySelectorAll('a')).map((a) => a.getAttribute('href') ?? '')
    expect(hrefs.every((href) => href.startsWith('/') || href.startsWith('#'))).toBe(true)
  })

  it('More entries are labelled as coming soon and are not interactive', () => {
    renderRoute(`${base}/more`)
    const main = screen.getByRole('main')
    for (const label of [
      'Speakers',
      'Venues and maps',
      'Announcements',
      'Conference information',
      'Sponsors and partners',
      'Resources',
      'My profile',
      'Help',
    ]) {
      const item = within(main).getByText(label).closest('li')
      expect(item).not.toBeNull()
      expect(within(item as HTMLElement).getByText('Coming soon')).toBeInTheDocument()
      expect(within(item as HTMLElement).queryByRole('link')).toBeNull()
      expect(within(item as HTMLElement).queryByRole('button')).toBeNull()
    }
  })

  it('account placeholder explains that sign-in is unavailable', async () => {
    const user = userEvent.setup()
    renderRoute(base)
    await user.click(screen.getAllByRole('button', { name: 'Account' })[0])
    expect(screen.getByText(/Sign-in is not available yet/)).toBeInTheDocument()
  })
})

describe('branding', () => {
  it('applies conference branding tokens from configuration', () => {
    renderRoute(base)
    const themed = document.querySelector('[data-conference="oes2027"]') as HTMLElement
    expect(themed.style.getPropertyValue('--brand-primary')).toBe('#173C34')
    expect(themed.style.getPropertyValue('--brand-accent')).toBe('#D5A052')
  })
})

describe('admin placeholder', () => {
  it('is separate from attendee navigation and exposes no functionality', () => {
    renderRoute('/admin')
    expect(screen.getByRole('heading', { level: 1, name: 'Administration' })).toBeInTheDocument()
    expect(screen.getByText(/not been\s+implemented/i)).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('is not linked from attendee pages', () => {
    renderRoute(base)
    const hrefs = Array.from(document.querySelectorAll('a')).map((a) => a.getAttribute('href'))
    expect(hrefs.some((href) => href?.startsWith('/admin'))).toBe(false)
  })
})

describe('design system preview', () => {
  it('renders with navigation states', async () => {
    render(<DesignPreviewApp />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Design system preview' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Primary' })).getByRole('link', { name: 'Schedule' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(await axeViolations()).toEqual([])
  })

  it('is not part of the application routes', () => {
    renderRoute('/dev/design')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
  })
})

describe('automated accessibility checks (axe-core in jsdom)', () => {
  it.each([base, `${base}/schedule`, `${base}/my-agenda`, `${base}/attendees`, `${base}/more`, '/c/unknown', '/admin'])(
    '%s has no detectable violations',
    async (path) => {
      renderRoute(path)
      expect(await axeViolations()).toEqual([])
    },
  )
})
