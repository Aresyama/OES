import { CalendarClock, CircleX } from 'lucide-react'
import { scheduleStatusLabel } from '../../data/selectors'
import type { ScheduleStatus } from '../../data/types'
import { Badge } from '../ui/Badge'

/** Text and icon label for rescheduled or canceled sessions; nothing for scheduled ones. */
export function ScheduleStatusBadge({ status }: { status: ScheduleStatus }) {
  const label = scheduleStatusLabel[status]
  if (!label) return null
  return status === 'canceled' ? (
    <Badge tone="error" icon={<CircleX aria-hidden="true" size={14} />}>
      {label}
    </Badge>
  ) : (
    <Badge tone="warning" icon={<CalendarClock aria-hidden="true" size={14} />}>
      {label}
    </Badge>
  )
}
