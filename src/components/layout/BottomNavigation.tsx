import { NavLink } from 'react-router'
import type { NavItem } from '../../config/navigation'
import { conferencePath } from '../../conference/paths'
import { cn } from '../../lib/cn'

interface BottomNavigationProps {
  items: readonly NavItem[]
  conferenceSlug: string
}

export function BottomNavigation({ items, conferenceSlug }: BottomNavigationProps) {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:hidden"
    >
      <ul className="mx-auto flex h-[var(--nav-height)] max-w-xl">
        {items.map(({ label, section, icon: Icon }) => (
          <li key={section} className="min-w-0 flex-1 basis-0 overflow-hidden">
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
                  <span className="block max-w-full truncate">{label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
