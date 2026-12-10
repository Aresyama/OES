import { WifiOff } from 'lucide-react'
import { useBrowserOnline } from '../../pwa/useOnlineStatus'

/** Non-blocking notice for pages that only work online (administration, account data). Nothing is queued offline. */
export function OfflineNotice({ text }: { text: string }) {
  const online = useBrowserOnline()
  if (online) return null
  return (
    <div role="status" className="flex items-start gap-2 rounded-card border border-warning-border bg-warning-bg p-3 text-warning">
      <WifiOff aria-hidden="true" size={18} className="mt-0.5 shrink-0" />
      <p className="text-body text-text">{text}</p>
    </div>
  )
}
