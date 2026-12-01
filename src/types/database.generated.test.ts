import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..', '..')
const migrationsDir = join(root, 'supabase', 'migrations')
const generated = readFileSync(join(root, 'src', 'types', 'database.generated.ts'), 'utf8')

function migrationTables(): string[] {
  const sql = readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => readFileSync(join(migrationsDir, name), 'utf8'))
    .join('\n')
  const created = [...sql.matchAll(/create table public\.(\w+)/g)].map((m) => m[1])
  const dropped = new Set([...sql.matchAll(/drop table (?:if exists )?public\.(\w+)/g)].map((m) => m[1]))
  return created.filter((name) => !dropped.has(name)).sort()
}

function generatedTables(): string[] {
  const tables = generated.slice(generated.indexOf('Tables: {'), generated.indexOf('Views: {'))
  return [...tables.matchAll(/^ {6}(\w+): \{$/gm)].map((m) => m[1]).sort()
}

describe('generated database types', () => {
  it('cover exactly the public tables created by migrations (regenerate after every migration)', () => {
    expect(generatedTables()).toEqual(migrationTables())
  })

  it('name the development project as their source', () => {
    expect(generated).toContain('njrhqkhmeipbuqptesyx')
    expect(generated).not.toContain('azmszfrkufuforbgnpjn')
  })
})
