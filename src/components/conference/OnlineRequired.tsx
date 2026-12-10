import { WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { useContentStatus } from '../../state/contexts'
import { Button } from '../ui/Button'
import { PageHeader } from '../ui/Headers'
import { EmptyState } from '../ui/States'

/**
 * Private features never work from saved information: while the app shows
 * offline content they explain that a connection is required instead.
 * Nothing private is stored for offline use.
 */
export function OnlineRequired({ feature, children }: { feature: string; children: ReactNode }) {
  const { offlineSavedAt, refresh, refreshing } = useContentStatus()
  if (!offlineSavedAt) return children
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={feature} />
      <EmptyState
      icon={<WifiOff size={24} />}
      title="This needs an internet connection"
      description="Personal and attendee information is never saved for offline use. Connect to the internet and try again. Calendar files you exported earlier keep working offline."
      action={
        <Button variant="secondary" disabled={refreshing} onClick={refresh}>
          {refreshing ? 'Reconnecting' : 'Try to reconnect'}
        </Button>
      }
      />
    </div>
  )
}
