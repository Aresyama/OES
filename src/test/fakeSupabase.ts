import { vi } from 'vitest'
import type { TypedSupabaseClient } from '../lib/supabase'

/**
 * Minimal in-memory stand-in for the parts of supabase-js used by live mode.
 * Unit tests only: real authentication is verified end to end on the hosted
 * development site.
 */
export interface FakeOptions {
  session?: FakeSession | null
  aal?: 'aal1' | 'aal2'
  tables?: Record<string, unknown[]>
  tableErrors?: Record<string, boolean>
  rpcResult?: string
  factors?: Array<{ id: string; factor_type: string; status: string }>
  /**
   * Handles inserts and deletes. The default applies them to `tables`
   * (duplicate primary keys fail with 23505). Return a promise to control
   * timing, or reject it to simulate a network failure.
   */
  /** Optional control over select timing: return a promise to delay or replace a table's result. */
  read?: (table: string, result: () => { data: unknown[] | null; error: unknown }) => Promise<unknown> | undefined
  write?: (request: WriteRequest) => Promise<{ data?: unknown; error: { code: string; message: string } | null }> | undefined
  /** Handles an RPC call; return undefined for the default behavior. */
  rpc?: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> | undefined
  /** Edge Function calls; default: the file validator reports a pass. */
  invoke?: (name: string, body: unknown) => Promise<{ data: unknown; error: unknown }> | undefined
  /** Every request fails without a response (status 0), like supabase-js without a connection. */
  offline?: boolean
}

const NETWORK_FAILURE = { data: null, error: { message: 'TypeError: Failed to fetch', code: '' }, status: 0 }

export interface WriteRequest {
  table: string
  op: 'insert' | 'update' | 'delete'
  row?: Record<string, unknown>
  filters: Record<string, unknown>
}

let profileCounter = 0
/** A fresh profile id in UUID format, like the database default. */
export function fakeUuid(n = ++profileCounter): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

const DIRECTORY_FIELDS = [
  'conference_id',
  'user_id',
  'first_name',
  'last_name',
  'organization',
  'professional_title',
  'biography',
  'interests',
  'website_url',
  'linkedin_url',
] as const

/**
 * Mirrors the database triggers for attendee_profiles: defaults, email
 * sharing only with directory participation and an email (and never for a
 * contact email changed in the same write), and the consented
 * attendee_directory projection.
 */
function applyProfileRules(tables: Record<string, unknown[]>, profile: Record<string, unknown>, previousEmail?: unknown) {
  if (!profile.directory_opt_in || !profile.public_email) profile.show_public_email = false
  if (previousEmail !== undefined && (previousEmail ?? null) !== (profile.public_email ?? null)) profile.show_public_email = false
  const directory = ((tables.attendee_directory ??= []) as Array<Record<string, unknown>>).filter(
    (r) => r.attendee_profile_id !== profile.id,
  )
  if (profile.directory_opt_in) {
    const listing: Record<string, unknown> = { attendee_profile_id: profile.id, photo_url: null, updated_at: new Date().toISOString() }
    for (const f of DIRECTORY_FIELDS) listing[f] = profile[f] ?? null
    listing.interests = profile.interests ?? []
    listing.public_email = profile.show_public_email ? profile.public_email : null
    directory.push(listing)
  }
  tables.attendee_directory = directory
}

const profileDefaults = {
  organization: null,
  professional_title: null,
  biography: null,
  interests: [],
  photo_url: null,
  website_url: null,
  linkedin_url: null,
  public_email: null,
  show_public_email: false,
  directory_opt_in: false,
}

export interface FakeSession {
  access_token: string
  user: { id: string; email: string }
}

export function fakeSession(id = 'user-1', email = 'person@example.test'): FakeSession {
  return { access_token: 'token', user: { id, email } }
}

type Listener = (event: string, session: FakeSession | null) => void

export function createFakeClient(options: FakeOptions = {}) {
  let session = options.session ?? null
  let aal = options.aal ?? 'aal1'
  let offline = options.offline ?? false
  const listeners: Listener[] = []
  // Copied so writes never leak into shared fixtures; tests reach the copy through `tables`.
  const tables: Record<string, unknown[]> = Object.fromEntries(
    Object.entries(options.tables ?? {}).map(([name, rows]) => [name, rows.map((row) => ({ ...(row as object) }))]),
  )
  const emit = (event: string) => listeners.forEach((l) => l(event, session))

  const matches = (row: Record<string, unknown>, filters: Record<string, unknown>) =>
    Object.entries(filters).every(([k, v]) => row[k] === v)

  const applyWrite = (request: WriteRequest): { data: unknown[] | null; error: { code: string; message: string } | null } => {
    const rows = (tables[request.table] ??= []) as Array<Record<string, unknown>>
    const profiles = request.table === 'attendee_profiles'
    if (request.op === 'insert' && request.row) {
      const row = request.row
      // Profile photographs are not client-writable (Phase 009 column privileges).
      if (profiles && 'photo_url' in row) return { data: null, error: { code: '42501', message: 'permission denied' } }
      const duplicate = profiles
        ? rows.some((r) => r.conference_id === row.conference_id && r.user_id === row.user_id)
        : rows.some((r) => Object.keys(row).every((k) => r[k] === row[k]))
      if (duplicate) return { data: null, error: { code: '23505', message: 'duplicate key' } }
      const stored = profiles ? { ...profileDefaults, id: fakeUuid(), ...row } : { ...row, added_at: new Date().toISOString() }
      rows.push(stored)
      if (profiles) applyProfileRules(tables, stored)
      return { data: [{ ...stored }], error: null }
    }
    if (request.op === 'update') {
      if (profiles && 'photo_url' in (request.row ?? {})) return { data: null, error: { code: '42501', message: 'permission denied' } }
      const changed = rows.filter((r) => matches(r, request.filters))
      for (const r of changed) {
        const previousEmail = r.public_email ?? null
        Object.assign(r, request.row)
        if (profiles) applyProfileRules(tables, r, previousEmail)
      }
      return { data: changed.map((r) => ({ ...r })), error: null }
    }
    const removed = rows.filter((r) => matches(r, request.filters))
    tables[request.table] = rows.filter((r) => !matches(r, request.filters))
    if (profiles) {
      const ids = new Set(removed.map((r) => r.id))
      tables.attendee_directory = ((tables.attendee_directory ?? []) as Array<Record<string, unknown>>).filter(
        (r) => !ids.has(r.attendee_profile_id),
      )
    }
    return { data: removed, error: null }
  }

  const builder = (table: string) => {
    // Filters behave like PostgREST for the columns the rows carry, so tests can
    // include rows that an administrator's policies would return (drafts).
    const filters: Array<(row: Record<string, unknown>) => boolean> = []
    const has = (row: Record<string, unknown>, col: string) => col in row
    let limit: number | null = null
    let countMode: { head: boolean } | null = null
    const result = () => {
      if (offline) return NETWORK_FAILURE
      if (options.tableErrors?.[table]) return { data: null, error: { message: 'failed' } }
      const all = ((tables[table] ?? []) as Array<Record<string, unknown>>).filter((row) => filters.every((f) => f(row)))
      const data = limit === null ? all : all.slice(0, limit)
      return countMode ? { data: countMode.head ? null : data, count: all.length, error: null } : { data, error: null }
    }
    const b: Record<string, unknown> = {}
    let write: WriteRequest | null = null
    let single: 'one' | 'maybe' | null = null
    for (const m of ['order', 'upsert']) b[m] = vi.fn(() => b)
    b.select = vi.fn((_columns?: string, opts?: { count?: string; head?: boolean }) => {
      if (opts?.count) countMode = { head: Boolean(opts.head) }
      return b
    })
    b.limit = vi.fn((n: number) => {
      limit = n
      return b
    })
    b.update = vi.fn((row: Record<string, unknown>) => {
      write = { table, op: 'update', row, filters: {} }
      return b
    })
    b.insert = vi.fn((row: Record<string, unknown>) => {
      write = { table, op: 'insert', row, filters: {} }
      return b
    })
    b.delete = vi.fn(() => {
      write = { table, op: 'delete', filters: {} }
      return b
    })
    b.eq = vi.fn((col: string, value: unknown) => {
      if (write) write.filters[col] = value
      filters.push((row) => !has(row, col) || row[col] === value)
      return b
    })
    b.lte = vi.fn((col: string, value: string) => {
      filters.push((row) => !has(row, col) || (row[col] !== null && Date.parse(String(row[col])) <= Date.parse(value)))
      return b
    })
    b.or = vi.fn((expression: string) => {
      const clauses = expression.split(',').map((c) => c.split('.'))
      filters.push((row) =>
        clauses.some(([col, op, ...rest]) => {
          if (!has(row, col)) return true
          const value = rest.join('.').replace(/^"|"$/g, '')
          if (op === 'is' && value === 'null') return row[col] === null
          if (op === 'gt') return row[col] !== null && Date.parse(String(row[col])) > Date.parse(value)
          throw new Error(`Unsupported fake filter ${op}`)
        }),
      )
      return b
    })
    const runWrite = (request: WriteRequest) => options.write?.(request) ?? Promise.resolve(applyWrite(request))
    const pick = (r: { data?: unknown; error: unknown; status?: number }, mode: 'one' | 'maybe') => {
      if (r.error) return { data: null, error: r.error, status: r.status }
      const first = Array.isArray(r.data) ? (r.data[0] ?? null) : (r.data ?? null)
      return mode === 'one' && !first ? { data: null, error: { code: 'PGRST116', message: 'no rows' } } : { data: first, error: null }
    }
    b.maybeSingle = vi.fn(() => {
      single = 'maybe'
      return b
    })
    b.single = vi.fn(() => {
      single = 'one'
      return b
    })
    // Like supabase-js, nothing "executes" until the builder is awaited or then() is called.
    b.then = vi.fn((resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => {
      const mode = single
      const shape = (r: unknown) => (mode ? pick(r as { data?: unknown; error: unknown }, mode) : r)
      if (write) return runWrite(write).then(shape).then(resolve, reject)
      return (options.read?.(table, result) ?? Promise.resolve(result())).then(shape).then(resolve, reject)
    })
    return b
  }

  const auth = {
    getSession: vi.fn(async () => ({ data: { session }, error: null })),
    onAuthStateChange: vi.fn((listener: Listener) => {
      listeners.push(listener)
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    }),
    signInWithOtp: vi.fn(async (_args: { email: string }) => ({ data: { user: null, session: null }, error: null as unknown })),
    verifyOtp: vi.fn(async (args: { email: string; token: string }) => {
      session = fakeSession('user-1', args.email)
      return { data: { session, user: session.user }, error: null as unknown }
    }),
    signOut: vi.fn(async () => {
      session = null
      emit('SIGNED_OUT')
      return { error: null }
    }),
    mfa: {
      getAuthenticatorAssuranceLevel: vi.fn(async () => ({
        data: session ? { currentLevel: aal, nextLevel: aal } : { currentLevel: null, nextLevel: null },
        error: null,
      })),
      listFactors: vi.fn(async () => ({ data: { all: options.factors ?? [], totp: [] }, error: null })),
      enroll: vi.fn(async () => ({
        data: { id: 'factor-new', type: 'totp', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg/>', secret: 'SETUPKEY123', uri: 'otpauth://x' } },
        error: null as unknown,
      })),
      unenroll: vi.fn(async () => ({ data: {}, error: null })),
      challengeAndVerify: vi.fn(async () => {
        aal = 'aal2'
        emit('MFA_CHALLENGE_VERIFIED')
        return { data: {}, error: null as unknown }
      }),
    },
  }

  const bucket = {
    createSignedUrls: vi.fn(async (paths: string[], _seconds: number) => ({
      data: paths.map((path) => ({ path, signedUrl: `https://storage.example.test/signed/${path}?token=t`, error: null })),
      error: null as unknown,
    })),
    upload: vi.fn(async (path: string, _file: unknown, _opts?: unknown) => ({ data: { path }, error: null as unknown })),
    remove: vi.fn(async (paths: string[]) => ({ data: paths.map((name) => ({ name })), error: null as unknown })),
  }

  const client = {
    auth,
    storage: { from: vi.fn((_bucket: string) => bucket) },
    functions: {
      invoke: vi.fn(async (name: string, opts: { body?: unknown } = {}) =>
        options.invoke?.(name, opts.body) ?? (offline ? { data: null, error: { name: 'FunctionsFetchError' } } : { data: { ok: true, status: 'passed' }, error: null })),
    },
    rpc: vi.fn(async (name: string, args: Record<string, unknown> = {}) => {
      if (offline) return NETWORK_FAILURE
      const custom = options.rpc?.(name, args)
      if (custom) return custom
      if (name === 'withdraw_directory_consent') {
        for (const r of (tables.attendee_profiles ?? []) as Array<Record<string, unknown>>) {
          if (r.conference_id === args.p_conference_id && r.user_id === session?.user.id) {
            r.directory_opt_in = false
            r.show_public_email = false
            applyProfileRules(tables, r)
          }
        }
        return { data: null, error: null }
      }
      return { data: options.rpcResult ?? 'verified', error: null }
    }),
    from: vi.fn((table: string) => builder(table)),
  }

  return {
    client: client as unknown as TypedSupabaseClient,
    raw: client,
    tables,
    /** Simulates losing or regaining the connection. */
    setOffline(next: boolean) {
      offline = next
    },
    /** Simulates a session change from another tab or a token refresh. */
    setSession(next: FakeSession | null, event = next ? 'SIGNED_IN' : 'SIGNED_OUT') {
      session = next
      emit(event)
    },
  }
}
