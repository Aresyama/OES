import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../test/fakeSupabase'
import { liveConferenceRow, liveTables } from '../test/liveFixtures'
import { toConferenceConfig, toScheduleStatus } from './liveMappers'
import { indexContent, sessionTypeLabel, sessionTypeOptions } from './selectors'
import { ConferenceUnavailableError, createSupabaseDataSource, LiveDataError, loadLiveConference } from './supabaseDataSource'

const NOW = new Date('2026-12-05T18:00:00Z')
const ts = '2026-12-01T00:00:00Z'
const source = (tables: Record<string, unknown[]>, isSample = true) =>
  createSupabaseDataSource(createFakeClient({ tables }).client, isSample, () => NOW)

const session = (id: string, overrides: Record<string, unknown> = {}) => ({
  ...(liveTables.sessions[0] as Record<string, unknown>),
  id,
  title: id,
  ...overrides,
})

describe('live data mapping', () => {
  it('maps a conference row to the existing ConferenceConfig model', () => {
    const config = toConferenceConfig({ ...liveConferenceRow, primary_color: 'not-a-color', contact_email: 'info@example.test' }, true)
    expect(config).toMatchObject({
      id: 'conf-1',
      slug: 'oes2027',
      shortName: 'Outdoor Economy Summit',
      timeZone: 'America/Los_Angeles',
      startDate: '2027-10-05',
      isPlaceholderContent: true,
      organizerContact: { name: null, email: 'info@example.test', phone: null, websiteUrl: null },
    })
    expect(config.branding.primaryColor).toBe('#173C34')
  })

  it('maps schedule_status values and treats unknown values as scheduled', () => {
    expect(toScheduleStatus('scheduled')).toBe('scheduled')
    expect(toScheduleStatus('rescheduled')).toBe('rescheduled')
    expect(toScheduleStatus('canceled')).toBe('canceled')
    expect(toScheduleStatus('postponed')).toBe('scheduled')
  })

  it('loads published conferences by lower-cased slug and returns null otherwise', async () => {
    const fake = createFakeClient({ tables: { conferences: [liveConferenceRow] } })
    expect((await loadLiveConference(fake.client, 'OES2027', false))?.id).toBe('conf-1')
    expect(fake.raw.from).toHaveBeenCalledWith('conferences')
    const empty = createFakeClient({ tables: { conferences: [] } })
    expect(await loadLiveConference(empty.client, 'missing', false)).toBeNull()
  })

  it('does not open a draft conference for an administrator whose policies can read it', async () => {
    const fake = createFakeClient({ tables: { conferences: [{ ...liveConferenceRow, status: 'draft' }] } })
    expect(await loadLiveConference(fake.client, 'oes2027', false)).toBeNull()
  })

  it('loads public content into domain models', async () => {
    const content = await source(liveTables).loadContent('conf-1')
    expect(content.isSample).toBe(true)
    expect(content.welcomeMessage).toBe('Welcome to the live development conference.')
    expect(content.sessions.map((s) => [s.id, s.typeId, s.description, s.scheduleStatus, s.featured])).toEqual([
      ['ses-1', 'type-1', 'Live keynote description.', 'scheduled', true],
      ['ses-2', 'type-2', 'Short only', 'scheduled', false],
    ])
    expect(content.speakers[0]).toMatchObject({ name: 'Morgan Reed', featured: true })
    expect(content.announcements[0]).toMatchObject({ body: 'Hello from the database.', priority: 'urgent' })
    expect(content.resources[0]).toMatchObject({ kind: 'document', status: 'coming-soon' })
    expect(content.venues[0]).toMatchObject({ isIllustrative: true, address: null, mapUrl: null })
    expect(content.days[0]).toMatchObject({ date: '2027-10-05', order: 1 })
  })

  it('uses configured session types: database ids, configured labels and order, any name', async () => {
    const tables = {
      ...liveTables,
      session_types: [
        { id: 'type-x', conference_id: 'conf-1', name: 'Kayak Clinic', display_order: 1, status: 'published' },
        { id: 'type-1', conference_id: 'conf-1', name: 'Keynote', display_order: 2, status: 'published' },
        { id: 'type-2', conference_id: 'conf-1', name: 'Sunrise Paddle', display_order: 3, status: 'published' },
        { id: 'type-unused', conference_id: 'conf-1', name: 'Unused Type', display_order: 4, status: 'published' },
      ],
      sessions: [...liveTables.sessions, session('ses-3', { type_id: 'type-x', title: 'Estuary Kayak Clinic' })],
    }
    const index = indexContent(await source(tables).loadContent('conf-1'))
    expect(sessionTypeLabel(index, 'type-x')).toBe('Kayak Clinic')
    expect(sessionTypeOptions(index)).toEqual([
      { value: 'type-x', label: 'Kayak Clinic' },
      { value: 'type-1', label: 'Keynote' },
      { value: 'type-2', label: 'Sunrise Paddle' },
    ])
  })

  it('shows only published content even when the caller can read drafts', async () => {
    const tables = {
      ...liveTables,
      session_types: [
        ...liveTables.session_types,
        { id: 'type-draft', conference_id: 'conf-1', name: 'Draft Type', display_order: 9, status: 'draft' },
      ],
      venues: [
        ...liveTables.venues,
        { ...(liveTables.venues[0] as object), id: 'venue-draft', name: 'Draft Venue', status: 'draft' },
      ],
      rooms: [
        ...liveTables.rooms,
        { ...(liveTables.rooms[0] as object), id: 'room-in-draft-venue', venue_id: 'venue-draft', name: 'Hidden Room' },
      ],
      speakers: [
        ...liveTables.speakers,
        { ...(liveTables.speakers[0] as object), id: 'spk-draft', first_name: 'Draft', last_name: 'Speaker', status: 'draft' },
      ],
      sessions: [
        ...liveTables.sessions,
        session('ses-draft', { status: 'draft' }),
        session('ses-draft-type', { type_id: 'type-draft' }),
        session('ses-hidden-room', { room_id: 'room-in-draft-venue' }),
      ],
      session_speakers: [
        ...liveTables.session_speakers,
        { conference_id: 'conf-1', session_id: 'ses-1', speaker_id: 'spk-draft', display_order: 1, optional_role: null, created_at: ts },
        { conference_id: 'conf-1', session_id: 'ses-draft', speaker_id: 'spk-1', display_order: 0, optional_role: null, created_at: ts },
      ],
      announcements: [
        ...liveTables.announcements,
        { ...(liveTables.announcements[0] as object), id: 'ann-draft', status: 'draft' },
        { ...(liveTables.announcements[0] as object), id: 'ann-future', published_at: '2027-01-01T00:00:00Z' },
        { ...(liveTables.announcements[0] as object), id: 'ann-expired', expires_at: '2026-12-01T00:00:00Z' },
        { ...(liveTables.announcements[0] as object), id: 'ann-active-window', expires_at: '2026-12-31T00:00:00Z' },
      ],
      sponsors: [...liveTables.sponsors, { ...(liveTables.sponsors[0] as object), id: 'sp-draft', status: 'draft' }],
      information_items: [
        ...liveTables.information_items,
        { ...(liveTables.information_items[0] as object), id: 'info-draft', status: 'draft' },
      ],
      resources: [...liveTables.resources, { ...(liveTables.resources[0] as object), id: 'res-draft', status: 'draft' }],
      conference_days: [
        ...liveTables.conference_days,
        { ...(liveTables.conference_days[0] as object), id: 'day-draft', day_number: 2, status: 'draft' },
      ],
    }
    const content = await source(tables).loadContent('conf-1')
    expect(content.sessions.map((s) => s.id)).toEqual(['ses-1', 'ses-2'])
    expect(content.sessionTypes.map((t) => t.id)).toEqual(['type-1', 'type-2'])
    expect(content.venues.map((v) => v.id)).toEqual(['venue-1'])
    expect(content.rooms.map((r) => r.id)).toEqual(['room-1'])
    expect(content.speakers.map((s) => s.id)).toEqual(['spk-1'])
    expect(content.sessionSpeakers).toEqual([{ sessionId: 'ses-1', speakerId: 'spk-1', order: 0 }])
    expect(content.announcements.map((a) => a.id).sort()).toEqual(['ann-1', 'ann-active-window'])
    expect(content.sponsors.map((s) => s.id)).toEqual(['sp-1'])
    expect(content.information.map((i) => i.id)).toEqual(['info-1'])
    expect(content.resources.map((r) => r.id)).toEqual(['res-1'])
    expect(content.days.map((d) => d.id)).toEqual(['day-1'])
  })

  it('reports a conference that is no longer published as unavailable', async () => {
    const tables = { ...liveTables, conferences: [{ ...liveConferenceRow, status: 'draft' }] }
    await expect(source(tables).loadContent('conf-1')).rejects.toBeInstanceOf(ConferenceUnavailableError)
  })

  it('never requests the private resource storage path', async () => {
    const fake = createFakeClient({ tables: liveTables })
    await createSupabaseDataSource(fake.client, false).loadContent('conf-1')
    const index = fake.raw.from.mock.calls.findIndex((call) => call[0] === 'resources')
    const builder = fake.raw.from.mock.results[index]?.value as { select: { mock: { calls: string[][] } } }
    expect(builder.select.mock.calls[0]?.[0]).toContain('availability_status')
    expect(builder.select.mock.calls[0]?.[0]).not.toContain('storage_path')
  })

  it('rejects the whole load when any table fails instead of returning partial or sample content', async () => {
    for (const table of ['sessions', 'session_speakers', 'announcements']) {
      const fake = createFakeClient({ tables: liveTables, tableErrors: { [table]: true } })
      await expect(createSupabaseDataSource(fake.client, true).loadContent('conf-1')).rejects.toBeInstanceOf(LiveDataError)
    }
  })

  it('does not expose a simulated directory', async () => {
    const result = await source(liveTables).listDirectory('conf-1', { kind: 'guest' })
    expect(result).toEqual({ status: 'requires-verified-attendee' })
  })
})
