export const conferenceSections = {
  home: '',
  schedule: 'schedule',
  myAgenda: 'my-agenda',
  attendees: 'attendees',
  more: 'more',
} as const

export type ConferenceSection = keyof typeof conferenceSections

export function conferencePath(slug: string, section: ConferenceSection = 'home'): string {
  const segment = conferenceSections[section]
  return segment ? `/c/${slug}/${segment}` : `/c/${slug}`
}
