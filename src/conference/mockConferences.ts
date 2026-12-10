import type { ConferenceConfig } from './types'

/**
 * Local mock configuration. Will be replaced by database records.
 * Official dates, logo, registration URL and organizer contact are not yet
 * provided and are intentionally null.
 */
export const mockConferences: readonly ConferenceConfig[] = [
  {
    id: 'mock-oes2027',
    slug: 'oes2027',
    name: 'Outdoor Economy Summit 2027',
    shortName: 'Outdoor Economy Summit',
    year: 2027,
    location: 'Arcata, California',
    startDate: null,
    endDate: null,
    timeZone: 'America/Los_Angeles',
    branding: {
      primaryColor: '#2E5445',
      secondaryColor: '#3F6E53',
      accentColor: '#F5AC2C',
      subtleColor: '#E3EFE8',
      backgroundColor: '#F9F1DD',
      logoUrl: null,
    },
    registrationUrl: null,
    organizerContact: null,
    evaluationUrl: null,
    welcomeMessage:
      'Temporary welcome text. Official welcome content, dates and registration details will be published here.',
    isPlaceholderContent: true,
  },
]
