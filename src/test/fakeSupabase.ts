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
  write?: (request: WriteRequest) => Promise<{ error: { code: string; message: string } | null }> | undefined
}

export interface WriteRequest {
  table: string
  op: 'insert' | 'delete'
  row?: Record<string, unknown>
  filters: Record<string, unknown>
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
  const listeners: Listener[] = []
  // Copied so writes never leak into shared fixtures; tests reach the copy through `tables`.
  const tables: Record<string, unknown[]> = Object.fromEntries(
    Object.entries(options.tables ?? {}).map(([name, rows]) => [name, rows.map((row) => ({ ...(row as object) }))]),
  )
  const emit = (event: string) => listeners.forEach((l) => l(event, session))

  const applyWrite = (request: WriteRequest): { data: null; error: { code: string; message: string } | null } => {
    const rows = (tables[request.table] ??= []) as Array<Record<string, unknown>>
    if (request.op === 'insert' && request.row) {
      const row = request.row
      if (rows.some((r) => Object.keys(row).every((k) => r[k] === row[k]))) {
        return { data: null, error: { code: '23505', message: 'duplicate key' } }
      }
      rows.push({ ...row, added_at: new Date().toISOString() })
    } else {
      tables[request.table] = rows.filter((r) => !Object.entries(request.filters).every(([k, v]) => r[k] === v))
    }
    return { data: null, error: null }
  }

  const builder = (table: string) => {
    // Filters behave like PostgREST for the columns the rows carry, so tests can
    // include rows that an administrator's policies would return (drafts).
    const filters: Array<(row: Record<string, unknown>) => boolean> = []
    const has = (row: Record<string, unknown>, col: string) => col in row
    const result = () =>
      options.tableErrors?.[table]
        ? { data: null, error: { message: 'failed' } }
        : { data: ((tables[table] ?? []) as Array<Record<string, unknown>>).filter((row) => filters.every((f) => f(row))), error: null }
    const b: Record<string, unknown> = {}
    let write: WriteRequest | null = null
    for (const m of ['select', 'order', 'upsert']) b[m] = vi.fn(() => b)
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
    b.maybeSingle = vi.fn(async () => {
      const r = result()
      return r.error ? r : { data: (r.data as unknown[])[0] ?? null, error: null }
    })
    // Like supabase-js, nothing "executes" until the builder is awaited or then() is called.
    b.then = vi.fn((resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => {
      if (write) {
        const request = write
        const custom = options.write?.(request)
        return (custom ?? Promise.resolve(applyWrite(request))).then(resolve, reject)
      }
      return (options.read?.(table, result) ?? Promise.resolve(result())).then(resolve, reject)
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

  const client = {
    auth,
    rpc: vi.fn(async () => ({ data: options.rpcResult ?? 'verified', error: null })),
    from: vi.fn((table: string) => builder(table)),
  }

  return {
    client: client as unknown as TypedSupabaseClient,
    raw: client,
    tables,
    /** Simulates a session change from another tab or a token refresh. */
    setSession(next: FakeSession | null, event = next ? 'SIGNED_IN' : 'SIGNED_OUT') {
      session = next
      emit(event)
    },
  }
}
