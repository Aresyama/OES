import { Link } from 'react-router'
import { entityPath } from '../../conference/paths'
import { announcementPriorityLabel } from '../../data/selectors'
import type { Announcement } from '../../data/types'
import { formatDateTime } from '../../lib/time'
import { cn } from '../../lib/cn'
import { Badge, type BadgeTone } from '../ui/Badge'

const tone: Record<Announcement['priority'], BadgeTone> = { urgent: 'error', update: 'warning', information: 'info' }

interface AnnouncementCardProps {
  announcement: Announcement
  conferenceSlug: string
  timeZone: string
  headingLevel?: 2 | 3
  excerpt?: boolean
}

export function AnnouncementCard({ announcement, conferenceSlug, timeZone, headingLevel = 3, excerpt = true }: AnnouncementCardProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const urgent = announcement.priority === 'urgent'
  return (
    <article
      className={cn(
        'flex flex-col gap-2 rounded-card border p-4',
        urgent ? 'border-error-border bg-error-bg' : 'border-border bg-surface shadow-card',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={tone[announcement.priority]}>{announcementPriorityLabel[announcement.priority]}</Badge>
        <time dateTime={announcement.publishedAt} className="text-meta">
          {formatDateTime(announcement.publishedAt, timeZone)}
        </time>
      </div>
      <Heading className="text-card-heading">
        <Link
          to={entityPath.announcement(conferenceSlug, announcement.id)}
          className="underline-offset-4 hover:text-brand hover:underline"
        >
          {announcement.title}
        </Link>
      </Heading>
      <p className={cn('text-body', excerpt && 'line-clamp-2')}>{announcement.body}</p>
    </article>
  )
}
