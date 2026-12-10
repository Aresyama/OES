import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { applyUpdate, usePwaState } from '../../pwa/pwaState'
import { Button } from '../ui/Button'

/**
 * Offers a waiting application version. Never reloads on its own; "Update
 * now" waits while unsaved or in-progress work exists, and "Later" keeps the
 * current version until the next visit.
 */
export function AppUpdateBanner() {
  const { updateAvailable, updating } = usePwaState()
  const [later, setLater] = useState(false)
  const [blocked, setBlocked] = useState(false)
  if (!updateAvailable || later) return null
  return (
    <div role="status" className="border-b border-info-border bg-info-bg px-[max(var(--space-page-x),env(safe-area-inset-left))] pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-info">
      <div className="mx-auto flex w-full max-w-[var(--content-max-width)] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2">
          <RefreshCw aria-hidden="true" size={18} className="mt-0.5 shrink-0" />
          <div className="text-body text-text">
            <p>An updated version of the conference app is available.</p>
            {blocked && <p className="font-semibold">Save or discard your changes first, then choose Update now.</p>}
          </div>
        </div>
        <div className="flex gap-2">
          <Button size="sm" loading={updating} onClick={() => setBlocked(applyUpdate() === 'blocked')}>
            {updating ? 'Updating…' : 'Update now'}
          </Button>
          <Button size="sm" variant="secondary" disabled={updating} onClick={() => setLater(true)}>
            Later
          </Button>
        </div>
      </div>
    </div>
  )
}
