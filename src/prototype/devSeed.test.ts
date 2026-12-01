import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildDevelopmentSeed, devSeedUuid } from './devSeed'

const seedPath = join(process.cwd(), 'supabase/seeds/development.sql')

describe('development database seed', () => {
  it('is generated from the prototype dataset and kept in sync', async () => {
    const seed = await buildDevelopmentSeed()
    if (process.env.UPDATE_DEV_SEED === '1' || !existsSync(seedPath)) writeFileSync(seedPath, seed)
    expect(readFileSync(seedPath, 'utf8')).toBe(seed)
  })

  it('uses deterministic RFC 4122 version 5 identifiers', async () => {
    const a = await devSeedUuid('conf:oes2027')
    expect(a).toBe(await devSeedUuid('conf:oes2027'))
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(a).not.toBe(await devSeedUuid('conf:isolation-test-2027'))
  })

  it('contains no real personal data, registrants or credentials', async () => {
    const seed = await buildDevelopmentSeed()
    expect(seed).not.toMatch(/conference_registrants|auth\.users|attendee_profiles|@[a-z0-9-]+\.[a-z]/i)
    expect(seed).not.toMatch(/service_role|sb_secret|password/i)
    expect(seed).toContain('Fictional demonstration conference')
  })
})
