import { describe, expect, it } from 'vitest'
import { OFFLINE_MAX_AGE_MS } from './policy'
import { loadPublicContent } from './publicLoader'
import { buildSnapshot, isExpired, isWithinSizeLimit, validateSnapshot, type OfflineSnapshot } from './snapshot'
import { createMemoryStore, readSavedSnapshot, setOfflineStoreForTests } from './store'

const now = new Date('2027-04-01T12:00:00Z')

async function sample(): Promise<OfflineSnapshot> {
  const loaded = await loadPublicContent('oes2027')
  if (loaded.status !== 'ok') throw new Error('sample conference missing')
  const content = {
    ...loaded.content,
    speakers: loaded.content.speakers.map((s) => ({ ...s, photoUrl: 'https://x.supabase.co/storage/v1/object/sign/p.jpg?token=abc' })),
    resources: [
      ...loaded.content.resources,
      { id: 'doc', conferenceId: loaded.conference.id, title: 'Doc', description: null, status: 'available' as const, kind: 'document' as const, url: 'https://x.supabase.co/storage/v1/object/sign/d.pdf?token=t', order: 90 },
      { id: 'ext', conferenceId: loaded.conference.id, title: 'Ext', description: null, status: 'available' as const, kind: 'link' as const, url: 'https://example.org/info', order: 91 },
      { id: 'tok', conferenceId: loaded.conference.id, title: 'Tok', description: null, status: 'available' as const, kind: 'link' as const, url: 'https://example.org/file?token=secret', order: 92 },
    ],
  }
  const conference = { ...loaded.conference, branding: { ...loaded.conference.branding, logoUrl: 'https://x.supabase.co/storage/v1/object/sign/logo.png?token=z' } }
  return buildSnapshot('prototype', conference, content, now)
}

describe('offline snapshot', () => {
  it('contains no signed or storage URLs, keeps external links, and fits the size limit', async () => {
    const snapshot = await sample()
    const json = JSON.stringify(snapshot)
    expect(json).not.toMatch(/token=|storage\/v1/)
    expect(snapshot.conference.branding.logoUrl).toBeNull()
    expect(snapshot.content.resources.find((r) => r.id === 'doc')!.url).toBeNull()
    expect(snapshot.content.resources.find((r) => r.id === 'ext')!.url).toBe('https://example.org/info')
    expect(isWithinSizeLimit(snapshot)).toBe(true)
  })

  it('contains only public conference content: no agenda, profile, directory, account or admin fields', async () => {
    const snapshot = await sample()
    expect(Object.keys(snapshot).sort()).toEqual(['conference', 'conferenceId', 'content', 'format', 'mode', 'savedAt', 'slug'])
    expect(Object.keys(snapshot.content)).not.toEqual(expect.arrayContaining(['agenda']))
    expect(JSON.stringify(snapshot)).not.toMatch(/"(email|userId|user_id|agenda|directory|registrant|membership|access_token|refresh_token)"/i)
  })

  it('rejects content from another conference', async () => {
    const snapshot = await sample()
    expect(() => buildSnapshot('prototype', { ...snapshot.conference, id: 'other' }, snapshot.content, now)).toThrow()
  })

  it('restores only valid snapshots of the expected conference and mode', async () => {
    const snapshot = await sample()
    const raw = JSON.parse(JSON.stringify(snapshot)) as OfflineSnapshot
    expect(validateSnapshot(raw, { slug: 'oes2027', mode: 'prototype' })).not.toBeNull()
    expect(validateSnapshot(raw, { slug: 'oes2027', mode: 'live' })).toBeNull()
    expect(validateSnapshot(raw, { slug: 'other', mode: 'prototype' })).toBeNull()
    expect(validateSnapshot(raw, { slug: 'oes2027', mode: 'prototype', conferenceId: 'other' })).toBeNull()
    expect(validateSnapshot({ ...raw, format: 999 }, { slug: 'oes2027', mode: 'prototype' })).toBeNull()
    expect(validateSnapshot('garbage', { slug: 'oes2027', mode: 'prototype' })).toBeNull()
    const foreign = { ...raw, content: { ...raw.content, sessions: raw.content.sessions.map((s, i) => (i === 0 ? { ...s, conferenceId: 'other' } : s)) } }
    expect(validateSnapshot(foreign, { slug: 'oes2027', mode: 'prototype' })).toBeNull()
    const dangling = { ...raw, content: { ...raw.content, sessionSpeakers: [...raw.content.sessionSpeakers, { sessionId: 'missing', speakerId: 'missing', order: 0 }] } }
    expect(validateSnapshot(dangling, { slug: 'oes2027', mode: 'prototype' })).toBeNull()
  })

  it('expires after seven days and rejects future timestamps', () => {
    expect(isExpired({ savedAt: now.toISOString() }, now)).toBe(false)
    expect(isExpired({ savedAt: new Date(now.getTime() - OFFLINE_MAX_AGE_MS - 1).toISOString() }, now)).toBe(true)
    expect(isExpired({ savedAt: new Date(now.getTime() + 60 * 60 * 1000).toISOString() }, now)).toBe(true)
    expect(isExpired({ savedAt: 'not a date' }, now)).toBe(true)
  })

  it('removes corrupt records and keeps expired ones without presenting them', async () => {
    const store = createMemoryStore()
    setOfflineStoreForTests(store)
    store.records.set('oes2027', { format: 1, nonsense: true })
    expect(await readSavedSnapshot('oes2027', now)).toEqual({ status: 'none' })
    expect(store.records.has('oes2027')).toBe(false)

    const snapshot = await sample()
    await store.put(snapshot)
    expect((await readSavedSnapshot('oes2027', now)).status).toBe('usable')
    const later = new Date(now.getTime() + OFFLINE_MAX_AGE_MS + 1000)
    expect(await readSavedSnapshot('oes2027', later)).toEqual({ status: 'expired', savedAt: snapshot.savedAt })
    expect(store.records.has('oes2027')).toBe(true)
  })
})
