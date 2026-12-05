import { RotateCw } from 'lucide-react'
import { useConference } from '../../conference/context'
import { formatTime, timeZoneName } from '../../lib/time'
import { useContentStatus } from '../../state/contexts'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'

export const STALE_CONTENT_MESSAGE = 'Unable to refresh conference information. Some details may have changed.'

function useLastUpdatedLabel(): string | null {
  const { timeZone } = useConference()
  const { lastUpdated } = useContentStatus()
  return lastUpdated ? `${formatTime(lastUpdated, timeZone)} ${timeZoneName(timeZone, lastUpdated)}` : null
}

/** Shown across the app when the latest refresh failed and older content is displayed. */
export function StaleContentBanner() {
  const { stale, refreshing, refresh } = useContentStatus()
  const updated = useLastUpdatedLabel()
  if (!stale) return null
  return (
    <div className="px-[max(var(--space-page-x),env(safe-area-inset-left))] pt-4">
      <div className="mx-auto w-full max-w-[var(--content-max-width)]">
        <Alert tone="warning" title={STALE_CONTENT_MESSAGE} live>
          <div className="flex flex-wrap items-center gap-3">
            {updated && <span>Last updated {updated}.</span>}
            <Button
              variant="secondary"
              size="sm"
              icon={<RotateCw aria-hidden="true" size={16} />}
              disabled={refreshing}
              onClick={refresh}
            >
              {refreshing ? 'Retrying' : 'Retry'}
            </Button>
          </div>
        </Alert>
      </div>
    </div>
  )
}

/** "Updated 10:32 AM PDT" with a manual refresh button. */
export function RefreshControl() {
  const { refreshing, refresh } = useContentStatus()
  const updated = useLastUpdatedLabel()
  return (
    <div className="flex flex-wrap items-center gap-2 text-meta">
      {updated && <span>Updated {updated}</span>}
      <Button
        variant="ghost"
        size="sm"
        icon={<RotateCw aria-hidden="true" size={16} className={refreshing ? 'animate-spin motion-reduce:animate-none' : undefined} />}
        disabled={refreshing}
        onClick={refresh}
      >
        {refreshing ? 'Refreshing' : 'Refresh'}
      </Button>
    </div>
  )
}
