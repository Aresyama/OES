/** Fictional rows shaped like the development database, for live-mode unit tests. */
const ts = '2026-12-01T00:00:00Z'

export const liveConferenceRow = {
  id: 'conf-1',
  organization_id: 'org-1',
  slug: 'oes2027',
  name: 'Outdoor Economy Summit 2027',
  short_name: 'Outdoor Economy Summit',
  year: 2027,
  description: 'Fictional demonstration conference.',
  location: 'Arcata, California',
  time_zone: 'America/Los_Angeles',
  start_date: '2027-10-05',
  end_date: '2027-10-07',
  logo_url: null,
  logo_asset_id: null,
  registration_links: [],
  directory_open: true,
  primary_color: '#173C34',
  secondary_color: '#286052',
  accent_color: '#D5A052',
  subtle_color: '#DCE9DF',
  background_color: '#F7F8F4',
  welcome_message: 'Welcome to the live development conference.',
  registration_url: null,
  contact_name: null,
  contact_email: null,
  evaluation_url: null,
  status: 'published',
  published_at: ts,
  created_at: ts,
  updated_at: ts,
}

export const liveTables: Record<string, unknown[]> = {
  conferences: [liveConferenceRow],
  conference_days: [
    { id: 'day-1', conference_id: 'conf-1', date: '2027-10-05', day_number: 1, title: 'Connect and Explore', description: null, status: 'published', created_at: ts, updated_at: ts },
  ],
  session_types: [
    { id: 'type-1', conference_id: 'conf-1', name: 'Keynote', display_order: 1, status: 'published' },
    { id: 'type-2', conference_id: 'conf-1', name: 'Sunrise Paddle', display_order: 2, status: 'published' },
  ],
  tracks: [{ id: 'track-1', conference_id: 'conf-1', name: 'Economic Development', description: null, color: null, display_order: 1, status: 'published', created_at: ts, updated_at: ts }],
  venues: [{ id: 'venue-1', conference_id: 'conf-1', name: 'Summit Conference Center', description: 'Illustrative', display_order: 1, status: 'published', address: null, city: null, region: null, postal_code: null, country: null, latitude: null, longitude: null, map_url: null, accessibility_notes: null, parking_notes: null, created_at: ts, updated_at: ts }],
  rooms: [{ id: 'room-1', conference_id: 'conf-1', venue_id: 'venue-1', name: 'Main Hall', description: null, accessibility_notes: null, capacity: null, display_order: 1, status: 'published', created_at: ts, updated_at: ts }],
  speakers: [{ id: 'spk-1', conference_id: 'conf-1', first_name: 'Morgan', last_name: 'Reed', professional_title: 'Director', organization: 'Example Collaborative', biography: null, photo_url: null, website_url: null, linkedin_url: null, featured: true, status: 'published', created_at: ts, updated_at: ts }],
  sessions: [
    { id: 'ses-1', conference_id: 'conf-1', day_id: 'day-1', type_id: 'type-1', track_id: 'track-1', room_id: 'room-1', title: 'The Future of the Outdoor Economy (live)', short_description: null, description: 'Live keynote description.', start_at: '2027-10-05T16:30:00+00:00', end_at: '2027-10-05T17:15:00+00:00', notice: null, status: 'published', schedule_status: 'scheduled', featured: true, display_order: 1, created_at: ts, updated_at: ts },
    { id: 'ses-2', conference_id: 'conf-1', day_id: 'day-1', type_id: 'type-2', track_id: null, room_id: null, title: 'Sunrise Paddle', short_description: 'Short only', description: null, start_at: '2027-10-05T14:00:00+00:00', end_at: '2027-10-05T15:00:00+00:00', notice: null, status: 'published', schedule_status: 'scheduled', featured: false, display_order: 2, created_at: ts, updated_at: ts },
  ],
  session_speakers: [{ conference_id: 'conf-1', session_id: 'ses-1', speaker_id: 'spk-1', display_order: 0, optional_role: null, created_at: ts }],
  announcements: [{ id: 'ann-1', conference_id: 'conf-1', title: 'Welcome', message: 'Hello from the database.', priority: 'urgent', status: 'published', published_at: '2026-11-16T17:00:00Z', expires_at: null, created_at: ts, updated_at: ts }],
  resources: [{ id: 'res-1', conference_id: 'conf-1', title: 'Program', description: null, kind: 'document', url: null, status: 'published', availability_status: 'coming_soon', display_order: 1, created_at: ts, updated_at: ts }],
  sponsors: [{ id: 'sp-1', conference_id: 'conf-1', name: 'Example Partner', tier: 'Partner', description: null, logo_url: null, website_url: null, display_order: 1, status: 'published', created_at: ts, updated_at: ts }],
  information_items: [{ id: 'info-1', conference_id: 'conf-1', title: 'Parking', category: 'transportation', content: 'To be announced.', is_pending: true, display_order: 1, status: 'published', created_at: ts, updated_at: ts }],
}
