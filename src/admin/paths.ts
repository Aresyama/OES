export const adminSections = {
  overview: '',
  settings: 'settings',
  createNext: 'settings/create-next',
  schedule: 'schedule',
  program: 'program',
  speakers: 'speakers',
  locations: 'locations',
  announcements: 'announcements',
  resources: 'resources',
  sponsors: 'sponsors',
  info: 'info',
  attendees: 'attendees',
  importRegistrations: 'attendees/import',
  importHistory: 'attendees/history',
  files: 'files',
  activity: 'activity',
  preview: 'preview',
} as const

export type AdminSection = keyof typeof adminSections

export function adminPath(slug: string, section: AdminSection = 'overview'): string {
  const suffix = adminSections[section]
  return `/admin/c/${encodeURIComponent(slug)}${suffix ? `/${suffix}` : ''}`
}

export const sessionEditorPath = (slug: string, sessionId: string | 'new') => `${adminPath(slug, 'schedule')}/${sessionId}`
