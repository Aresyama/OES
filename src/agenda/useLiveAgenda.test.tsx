import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeClient, type FakeOptions, type WriteRequest } from '../test/fakeSupabase'
import { useLiveAgenda, type MutationOutcome } from './useLiveAgenda'

const entry = (user: string, session: string, conference = 'conf-1') => ({
  conference_id: conference,
  user_id: user,
  session_id: session,
  added_at: '2026-12-05T00:00:00Z',
})

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void }
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const flush = () => act(async () => {})

function setup(options: FakeOptions = {}, initial: { userId?: string | null; conferenceId?: string } = {}) {
  const fake = createFakeClient({ tables: { agenda_entries: [entry('user-1', 's-1'), entry('user-2', 's-9')] }, ...options })
  const outcomes: MutationOutcome[] = []
  const hook = renderHook(
    (props: { userId: string | null; conferenceId: string; contentVersion?: unknown }) =>
      useLiveAgenda({
        client: fake.client,
        conferenceId: props.conferenceId,
        userId: props.userId,
        contentVersion: props.contentVersion ?? 1,
        onMutation: (o) => outcomes.push(o),
      }),
    {
      initialProps: {
        userId: initial.userId === undefined ? 'user-1' : initial.userId,
        conferenceId: initial.conferenceId ?? 'conf-1',
      } as { userId: string | null; conferenceId: string; contentVersion?: unknown },
    },
  )
  const ids = () => [...hook.result.current.savedIds].sort()
  const selects = () => fake.raw.from.mock.calls.filter((_, i) => {
    const b = fake.raw.from.mock.results[i]?.value as { insert: { mock: { calls: unknown[] } }; delete: { mock: { calls: unknown[] } } }
    return b.insert.mock.calls.length === 0 && b.delete.mock.calls.length === 0
  }).length
  return { fake, hook, outcomes, ids, selects }
}

afterEach(() => vi.restoreAllMocks())

describe('live agenda data', () => {
  it('loads only the signed-in user’s entries for this conference', async () => {
    const { hook, ids, fake } = setup()
    expect(hook.result.current.status).toBe('loading')
    await flush()
    expect(hook.result.current.status).toBe('ready')
    expect(ids()).toEqual(['s-1'])
    const builder = fake.raw.from.mock.results[0]?.value as { eq: { mock: { calls: unknown[][] } } }
    expect(builder.eq.mock.calls).toEqual([
      ['conference_id', 'conf-1'],
      ['user_id', 'user-1'],
    ])
  })

  it('is idle for guests and requests nothing', async () => {
    const { hook, fake } = setup({}, { userId: null })
    await flush()
    expect(hook.result.current.status).toBe('idle')
    expect(fake.raw.from).not.toHaveBeenCalled()
  })

  it('adds optimistically, shows the entry as pending, and confirms on success', async () => {
    const write = deferred<{ error: null }>()
    const { hook, ids, outcomes, fake } = setup({ write: () => write.promise })
    await flush()
    act(() => hook.result.current.add('s-2'))
    expect(ids()).toEqual(['s-1', 's-2'])
    expect(hook.result.current.pendingIds.has('s-2')).toBe(true)
    expect(outcomes).toEqual([])
    await act(async () => write.resolve({ error: null }))
    expect(hook.result.current.pendingIds.size).toBe(0)
    expect(ids()).toEqual(['s-1', 's-2'])
    expect(outcomes).toEqual([{ op: 'add', sessionId: 's-2', ok: true, denied: false }])
    const inserted = fake.raw.from.mock.results.flatMap((r) => (r.value as { insert: { mock: { calls: unknown[][] } } }).insert.mock.calls)
    expect(inserted[0]?.[0]).toEqual({
      conference_id: 'conf-1',
      user_id: 'user-1',
      session_id: 's-2',
    })
  })

  it('ignores repeated clicks while a change is pending (one request, no duplicates)', async () => {
    const write = deferred<{ error: null }>()
    const writes: WriteRequest[] = []
    const { hook } = setup({
      write: (r) => {
        writes.push(r)
        return write.promise
      },
    })
    await flush()
    act(() => {
      hook.result.current.add('s-2')
      hook.result.current.add('s-2')
      hook.result.current.remove('s-2')
    })
    expect(writes).toHaveLength(1)
    await act(async () => write.resolve({ error: null }))
  })

  it('rolls back a refused save, reports it as denied and reconciles with the server', async () => {
    const { hook, ids, outcomes, selects } = setup({ write: () => Promise.resolve({ error: { code: '42501', message: 'rls' } }) })
    await flush()
    const before = selects()
    await act(async () => hook.result.current.add('s-2'))
    await flush()
    expect(ids()).toEqual(['s-1'])
    expect(outcomes).toEqual([{ op: 'add', sessionId: 's-2', ok: false, denied: true }])
    expect(selects()).toBe(before + 1)
  })

  it('treats a lost response as uncertain: shows failure, then reflects what the server actually stored', async () => {
    const { hook, ids, outcomes, fake } = setup({
      write: (r) => {
        // The insert reached the server, but the response never arrived.
        ;(fake.tables.agenda_entries as Array<Record<string, unknown>>).push({ ...r.row, added_at: 'x' })
        return Promise.reject(new TypeError('Failed to fetch'))
      },
    })
    await flush()
    await act(async () => hook.result.current.add('s-2'))
    await flush()
    expect(outcomes[0]).toMatchObject({ ok: false, denied: false })
    expect(ids()).toEqual(['s-1', 's-2'])
  })

  it('restores the entry when a removal fails', async () => {
    const write = deferred<{ error: { code: string; message: string } }>()
    const { hook, ids, outcomes } = setup({ write: () => write.promise })
    await flush()
    act(() => hook.result.current.remove('s-1'))
    expect(ids()).toEqual([])
    await act(async () => write.resolve({ error: { code: 'PGRST000', message: 'unavailable' } }))
    await flush()
    expect(ids()).toEqual(['s-1'])
    expect(outcomes).toEqual([{ op: 'remove', sessionId: 's-1', ok: false, denied: false }])
  })

  it('treats saving an already saved session and removing a removed one as success', async () => {
    const { hook, ids, outcomes, fake } = setup()
    await flush()
    // Saved meanwhile on another device:
    ;(fake.tables.agenda_entries as unknown[]).push(entry('user-1', 's-3'))
    await act(async () => hook.result.current.add('s-3'))
    await flush()
    expect(outcomes.at(-1)).toMatchObject({ op: 'add', ok: true })
    // Removed meanwhile on another device:
    fake.tables.agenda_entries = (fake.tables.agenda_entries as Array<{ session_id: string }>).filter((e) => e.session_id !== 's-1')
    await act(async () => hook.result.current.remove('s-1'))
    await flush()
    expect(outcomes.at(-1)).toMatchObject({ op: 'remove', ok: true })
    expect(ids()).toEqual(['s-3'])
  })

  it('discards a refresh that started before a save finished, so the save is never undone', async () => {
    const reads: Array<Deferred<unknown>> = []
    let controlReads = false
    const write = deferred<{ error: null }>()
    const { hook, ids, fake } = setup({
      read: (_table, result) => {
        if (!controlReads) return undefined
        const d = deferred<unknown>()
        const snapshot = result()
        reads.push(d)
        return d.promise.then(() => snapshot)
      },
      write: (r) => {
        ;(fake.tables.agenda_entries as Array<Record<string, unknown>>).push({ ...r.row })
        return write.promise
      },
    })
    await flush()
    controlReads = true
    act(() => hook.result.current.refresh()) // snapshot taken without s-2
    act(() => hook.result.current.add('s-2'))
    await act(async () => write.resolve({ error: null }))
    await act(async () => reads[0].resolve(null)) // the old snapshot arrives late
    expect(ids()).toEqual(['s-1', 's-2'])
    expect(reads).toHaveLength(2) // it was discarded and loaded again
    await act(async () => reads[1].resolve(null))
    expect(ids()).toEqual(['s-1', 's-2'])
  })

  it('shows changes made on another device after a refresh, without touching pending changes', async () => {
    const write = deferred<{ error: null }>()
    const { hook, ids, fake } = setup({
      write: (r) => {
        ;(fake.tables.agenda_entries as Array<Record<string, unknown>>).push({ ...r.row })
        return write.promise
      },
    })
    await flush()
    ;(fake.tables.agenda_entries as unknown[]).push(entry('user-1', 's-5'))
    act(() => hook.result.current.add('s-2'))
    await act(async () => hook.result.current.refresh())
    expect(ids()).toEqual(['s-1', 's-2'])
    await act(async () => write.resolve({ error: null }))
    await flush()
    expect(ids()).toEqual(['s-1', 's-2', 's-5'])
  })

  it('clears the previous user’s agenda immediately on account switch and ignores their late responses', async () => {
    const reads: Array<Deferred<unknown>> = []
    const { hook, ids } = setup({
      read: (_t, result) => {
        const d = deferred<unknown>()
        const snapshot = result()
        reads.push(d)
        return d.promise.then(() => snapshot)
      },
    })
    await flush()
    hook.rerender({ userId: 'user-2', conferenceId: 'conf-1' })
    expect(ids()).toEqual([])
    expect(hook.result.current.status).toBe('loading')
    await act(async () => reads[1].resolve(null))
    await act(async () => reads[0].resolve(null)) // user-1's late response
    expect(ids()).toEqual(['s-9'])
    hook.rerender({ userId: null, conferenceId: 'conf-1' })
    expect(ids()).toEqual([])
    expect(hook.result.current.status).toBe('idle')
  })

  it('ignores a late write response after switching conferences', async () => {
    const write = deferred<{ error: null }>()
    const { hook, ids, outcomes } = setup({ write: () => write.promise })
    await flush()
    act(() => hook.result.current.add('s-2'))
    hook.rerender({ userId: 'user-1', conferenceId: 'conf-2' })
    await flush()
    await act(async () => write.resolve({ error: null }))
    expect(outcomes).toEqual([])
    expect(ids()).toEqual([])
  })

  it('keeps the last agenda when a refresh fails, and reports an initial failure as an error', async () => {
    const errors: Record<string, boolean> = {}
    const { hook, ids } = setup({ tableErrors: errors })
    await flush()
    errors.agenda_entries = true
    await act(async () => hook.result.current.refresh())
    expect(hook.result.current).toMatchObject({ status: 'ready', stale: true })
    expect(ids()).toEqual(['s-1'])

    const failing = setup({ tableErrors: { agenda_entries: true } })
    await flush()
    expect(failing.hook.result.current.status).toBe('error')
    expect(failing.ids()).toEqual([])
  })

  it('reloads on reconnect, on return after the stale interval, and with the public content refresh', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const { hook, selects } = setup()
    await flush()
    expect(selects()).toBe(1)
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    expect(selects()).toBe(2)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(selects()).toBe(2) // still fresh
    vi.setSystemTime(Date.now() + 61_000)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(selects()).toBe(3)
    vi.setSystemTime(Date.now() + 61_000)
    hook.rerender({ userId: 'user-1', conferenceId: 'conf-1', contentVersion: 2 })
    await flush()
    expect(selects()).toBe(4)
    vi.useRealTimers()
  })
})
