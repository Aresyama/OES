import { Link } from 'react-router'
import { conferencePath } from '../../conference/paths'
import type { ConferenceConfig } from '../../conference/types'
import { AccountIconButton } from './AccountButton'
import { ConferenceMark } from './ConferenceMark'

/** Compact mobile header. Hidden at md and above, where DesktopNavigation shows branding. */
export function ConferenceHeader({ conference }: { conference: ConferenceConfig }) {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
      <div className="flex min-h-[var(--header-height)] items-center justify-between gap-3 pr-[max(var(--space-page-x),env(safe-area-inset-right))] pl-[max(var(--space-page-x),env(safe-area-inset-left))]">
        <Link to={conferencePath(conference.slug)} className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-button">
          <ConferenceMark conference={conference} />
          <span className="truncate text-card-heading text-brand">{conference.shortName}</span>
        </Link>
        <AccountIconButton />
      </div>
    </header>
  )
}
