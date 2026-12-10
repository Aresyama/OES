import { RotateCw, WifiOff } from 'lucide-react'
import { useConference } from '../../conference/context'
import { useSavedAtLabel } from '../../hooks/useSavedAtLabel'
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


/**
 * Persistent indicator while information saved on this device is shown
 * because the service cannot be reached.
 */
export function OfflineBanner() {
  const { offlineSavedAt, refreshing, refresh } = useContentStatus()
  const saved = useSavedAtLabel(offlineSavedAt)
  if (!offlineSavedAt) return null
  return (
    <div className="px-[max(var(--space-page-x),env(safe-area-inset-left))] pt-4">
      <div className="mx-auto w-full max-w-[var(--content-max-width)]">
        <section aria-labelledby="offline-banner-title" className="flex gap-3 rounded-card border border-warning-border bg-warning-bg p-4 text-warning">
          <WifiOff aria-hidden="true" size={20} className="mt-0.5 shrink-0" />
          <div className="flex min-w-0 flex-col gap-2">
            <h2 id="offline-banner-title" className="text-card-heading">
              You're offline
            </h2>
            <p className="text-body text-text">
              Showing conference information saved on {saved}. Session times and locations may have changed. Follow organizer
              instructions for current updates.
            </p>
            <div>
              <Button
                variant="secondary"
                size="sm"
                icon={<RotateCw aria-hidden="true" size={16} />}
                disabled={refreshing}
                onClick={refresh}
              >
                {refreshing ? 'Reconnecting' : 'Try to reconnect'}
              </Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

/** Shown across the app when the latest refresh failed and older content is displayed. */
export function StaleContentBanner() {
  const { stale, offlineSavedAt, refreshing, refresh } = useContentStatus()
  const updated = useLastUpdatedLabel()
  if (!stale || offlineSavedAt) return null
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
