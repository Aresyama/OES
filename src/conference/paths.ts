export const conferenceSections = {
  home: '',
  schedule: 'schedule',
  myAgenda: 'my-agenda',
  attendees: 'attendees',
  more: 'more',
  profile: 'profile',
  speakers: 'speakers',
  venues: 'venues',
  announcements: 'announcements',
  info: 'info',
  sponsors: 'sponsors',
  resources: 'resources',
  help: 'help',
  privacy: 'privacy',
  install: 'install',
  offline: 'offline',
  myPresentations: 'my-presentations',
} as const

export type ConferenceSection = keyof typeof conferenceSections

export function conferencePath(slug: string, section: ConferenceSection = 'home'): string {
  const segment = conferenceSections[section]
  return segment ? `/c/${slug}/${segment}` : `/c/${slug}`
}

const enc = encodeURIComponent

export const entityPath = {
  session: (slug: string, id: string) => `/c/${slug}/sessions/${enc(id)}`,
  speaker: (slug: string, id: string) => `/c/${slug}/speakers/${enc(id)}`,
  venue: (slug: string, id: string) => `/c/${slug}/venues/${enc(id)}`,
  announcement: (slug: string, id: string) => `/c/${slug}/announcements/${enc(id)}`,
  attendee: (slug: string, id: string) => `/c/${slug}/attendees/${enc(id)}`,
}
