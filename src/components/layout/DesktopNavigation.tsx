import { CircleUserRound } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import type { NavItem } from '../../config/navigation'
import { conferencePath } from '../../conference/paths'
import type { ConferenceConfig } from '../../conference/types'
import { cn } from '../../lib/cn'
import { ConferenceMark } from './ConferenceMark'

interface DesktopNavigationProps {
  items: readonly NavItem[]
  conference: ConferenceConfig
  onAccountClick: () => void
}

/** Persistent left navigation for tablet and desktop (md and above). */
export function DesktopNavigation({ items, conference, onAccountClick }: DesktopNavigationProps) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[var(--sidebar-width)] shrink-0 flex-col border-r border-border bg-surface md:flex">
      <Link
        to={conferencePath(conference.slug)}
        className="m-3 flex items-center gap-3 rounded-button p-2 hover:bg-hover"
      >
        <ConferenceMark conference={conference} size="md" />
        <span className="flex min-w-0 flex-col">
          <span className="text-card-heading leading-snug text-brand">{conference.shortName}</span>
          <span className="text-meta truncate">{conference.location}</span>
        </span>
      </Link>

      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-2">
        <ul className="flex flex-col gap-1">
          {items.map(({ label, section, icon: Icon }) => (
            <li key={section}>
              <NavLink
                to={conferencePath(conference.slug, section)}
                end={section === 'home'}
                className={({ isActive }) =>
                  cn(
                    'relative flex min-h-11 items-center gap-3 rounded-button px-3 text-[0.9375rem] transition-colors',
                    isActive
                      ? 'bg-selected font-semibold text-selected-text before:absolute before:top-2 before:bottom-2 before:left-0 before:w-1 before:rounded-pill before:bg-brand'
                      : 'font-medium text-text-secondary hover:bg-hover hover:text-text',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon aria-hidden="true" size={20} strokeWidth={isActive ? 2.4 : 1.9} />
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="border-t border-border p-3">
        <button
          type="button"
          onClick={onAccountClick}
          className="flex min-h-11 w-full items-center gap-3 rounded-button px-3 text-[0.9375rem] font-medium text-text-secondary hover:bg-hover hover:text-text"
        >
          <CircleUserRound aria-hidden="true" size={20} />
          Account
        </button>
      </div>
    </aside>
  )
}
