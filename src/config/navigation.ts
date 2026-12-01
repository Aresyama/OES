import { Bookmark, CalendarDays, Ellipsis, House, Users, type LucideIcon } from 'lucide-react'
import type { ConferenceSection } from '../conference/paths'

export interface NavItem {
  label: string
  section: ConferenceSection
  icon: LucideIcon
}

export const attendeeNavItems: readonly NavItem[] = [
  { label: 'Home', section: 'home', icon: House },
  { label: 'Schedule', section: 'schedule', icon: CalendarDays },
  { label: 'My Agenda', section: 'myAgenda', icon: Bookmark },
  { label: 'Attendees', section: 'attendees', icon: Users },
  { label: 'More', section: 'more', icon: Ellipsis },
]
