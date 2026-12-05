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
  const tables = options.tables ?? {}
  const emit = (event: string) => listeners.forEach((l) => l(event, session))

  const builder = (table: string) => {
    const result = () =>
      options.tableErrors?.[table]
        ? { data: null, error: { message: 'failed' } }
        : { data: tables[table] ?? [], error: null }
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order', 'upsert']) b[m] = vi.fn(() => b)
    b.maybeSingle = vi.fn(async () => {
      const r = result()
      return r.error ? r : { data: (r.data as unknown[])[0] ?? null, error: null }
    })
    // Like supabase-js, nothing "executes" until the builder is awaited or then() is called.
    b.then = vi.fn((resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(result()).then(resolve, reject))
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
    /** Simulates a session change from another tab or a token refresh. */
    setSession(next: FakeSession | null, event = next ? 'SIGNED_IN' : 'SIGNED_OUT') {
      session = next
      emit(event)
    },
  }
}
