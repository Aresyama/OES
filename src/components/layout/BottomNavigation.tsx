import { Menu } from 'lucide-react'
import { useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import type { NavItem } from '../../config/navigation'
import { conferencePath } from '../../conference/paths'
import { cn } from '../../lib/cn'
import { Dialog } from '../ui/Dialog'

interface BottomNavigationProps {
  items: readonly NavItem[]
  conferenceSlug: string
}

function isCurrent(pathname: string, slug: string, item: NavItem): boolean {
  const path = conferencePath(slug, item.section)
  return item.section === 'home' ? pathname === path : pathname === path || pathname.startsWith(`${path}/`)
}

/**
 * Mobile primary navigation. When the viewport is narrow relative to the
 * user's text size (below 19em, e.g. 200% text on a phone), the five labelled
 * destinations no longer fit, so the bar switches to a single Menu button that
 * opens the full list with readable, wrapping labels.
 */
export function BottomNavigation({ items, conferenceSlug }: BottomNavigationProps) {
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const current = items.find((item) => isCurrent(pathname, conferenceSlug, item))

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:hidden"
    >
      <ul className="mx-auto hidden h-[var(--nav-height)] max-w-xl [@media(min-width:19em)]:flex">
        {items.map(({ label, section, icon: Icon }) => (
          <li key={section} className="min-w-0 flex-1 basis-0">
            <NavLink
              to={conferencePath(conferenceSlug, section)}
              end={section === 'home'}
              className={({ isActive }) =>
                cn(
                  'flex h-full min-h-11 flex-col items-center justify-center gap-1 px-0.5 text-[0.6875rem] leading-none whitespace-nowrap',
                  isActive ? 'font-bold text-brand' : 'font-medium text-text-secondary hover:text-text',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'flex h-7 w-12 items-center justify-center rounded-pill transition-colors',
                      isActive && 'bg-selected',
                    )}
                  >
                    <Icon aria-hidden="true" size={22} strokeWidth={isActive ? 2.4 : 1.9} />
                  </span>
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>

      <div className="flex [@media(min-width:19em)]:hidden">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setMenuOpen(true)}
          className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left font-semibold text-brand"
        >
          <Menu aria-hidden="true" size={24} className="shrink-0" />
          <span>
            Menu
            {current && <span className="font-medium text-text-secondary">: {current.label}</span>}
          </span>
        </button>
        <Dialog open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu">
          <ul className="flex flex-col gap-1">
            {items.map(({ label, section, icon: Icon }) => (
              <li key={section}>
                <NavLink
                  to={conferencePath(conferenceSlug, section)}
                  end={section === 'home'}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-12 items-center gap-3 rounded-button px-3 py-2 text-body',
                      isActive ? 'bg-selected font-semibold text-selected-text' : 'text-text hover:bg-hover',
                    )
                  }
                >
                  <Icon aria-hidden="true" size={22} className="shrink-0" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </Dialog>
      </div>
    </nav>
  )
}
