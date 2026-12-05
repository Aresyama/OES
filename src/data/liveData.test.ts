import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../test/fakeSupabase'
import { liveConferenceRow, liveTables } from '../test/liveFixtures'
import { toConferenceConfig, toSessionTypeId } from './liveMappers'
import { createSupabaseDataSource, LiveDataError, loadLiveConference } from './supabaseDataSource'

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

  it('maps known session type names to prototype type ids and keeps unknown names', () => {
    expect(toSessionTypeId('Keynote')).toBe('keynote')
    expect(toSessionTypeId('panel discussion')).toBe('panel')
    expect(toSessionTypeId('Sunrise Paddle')).toBe('sunrise-paddle')
  })

  it('loads conferences by lower-cased slug and returns null when not visible', async () => {
    const fake = createFakeClient({ tables: { conferences: [liveConferenceRow] } })
    expect((await loadLiveConference(fake.client, 'OES2027', false))?.id).toBe('conf-1')
    expect(fake.raw.from).toHaveBeenCalledWith('conferences')
    const empty = createFakeClient({ tables: { conferences: [] } })
    expect(await loadLiveConference(empty.client, 'missing', false)).toBeNull()
  })

  it('loads public content into domain models', async () => {
    const fake = createFakeClient({ tables: liveTables })
    const content = await createSupabaseDataSource(fake.client, true).loadContent('conf-1')
    expect(content.isSample).toBe(true)
    expect(content.welcomeMessage).toBe('Welcome to the live development conference.')
    expect(content.sessions.map((s) => [s.id, s.typeId, s.description])).toEqual([
      ['ses-1', 'keynote', 'Live keynote description.'],
      ['ses-2', 'sunrise-paddle', 'Short only'],
    ])
    expect(content.speakers[0]?.name).toBe('Morgan Reed')
    expect(content.announcements[0]).toMatchObject({ body: 'Hello from the database.', priority: 'urgent' })
    expect(content.resources[0]).toMatchObject({ kind: 'file', status: 'coming-soon' })
    expect(content.venues[0]?.isIllustrative).toBe(true)
    expect(content.days[0]).toMatchObject({ date: '2027-10-05', order: 1 })
  })

  it('never requests the private resource storage path', async () => {
    const fake = createFakeClient({ tables: liveTables })
    await createSupabaseDataSource(fake.client, false).loadContent('conf-1')
    const index = fake.raw.from.mock.calls.findIndex((call) => call[0] === 'resources')
    const builder = fake.raw.from.mock.results[index]?.value as { select: { mock: { calls: string[][] } } }
    expect(builder.select.mock.calls[0]?.[0]).toContain('availability_status')
    expect(builder.select.mock.calls[0]?.[0]).not.toContain('storage_path')
  })

  it('reports failures instead of substituting local sample content', async () => {
    const fake = createFakeClient({ tables: liveTables, tableErrors: { sessions: true } })
    await expect(createSupabaseDataSource(fake.client, true).loadContent('conf-1')).rejects.toBeInstanceOf(LiveDataError)
  })

  it('does not expose a simulated directory', async () => {
    const fake = createFakeClient({ tables: liveTables })
    const result = await createSupabaseDataSource(fake.client, true).listDirectory('conf-1', { kind: 'guest' })
    expect(result).toEqual({ status: 'requires-verified-attendee' })
  })
})
