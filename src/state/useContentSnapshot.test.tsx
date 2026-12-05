import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyContent, type ConferenceDataSource } from '../data/dataSource'
import { ConferenceUnavailableError, LiveDataError } from '../data/supabaseDataSource'
import type { ConferenceContent } from '../data/types'
import { useContentSnapshot } from './useContentSnapshot'

const content = (conferenceId: string, welcome: string): ConferenceContent => ({ ...emptyContent(conferenceId), welcomeMessage: welcome })

/** A data source whose responses the test resolves or rejects explicitly. */
function controlledSource() {
  const pending: Array<{ conferenceId: string; resolve: (c: ConferenceContent) => void; reject: (e: unknown) => void }> = []
  const source: ConferenceDataSource = {
    loadContent: vi.fn(
      (conferenceId: string) =>
        new Promise<ConferenceContent>((resolve, reject) => {
          pending.push({ conferenceId, resolve, reject })
        }),
    ),
    listDirectory: vi.fn(),
    getDirectoryProfile: vi.fn(),
  }
  const getter = () => source
  return {
    getter,
    calls: () => (source.loadContent as ReturnType<typeof vi.fn>).mock.calls.length,
    async respond(welcome: string, index = pending.length - 1) {
      const p = pending[index]
      await act(async () => p.resolve(content(p.conferenceId, welcome)))
    },
    async fail(error: unknown = new LiveDataError('sessions'), index = pending.length - 1) {
      await act(async () => pending[index].reject(error))
    },
  }
}

let visibility: DocumentVisibilityState = 'visible'

beforeEach(() => {
  vi.useFakeTimers()
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function setVisibility(next: DocumentVisibilityState) {
  visibility = next
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

const flush = () => act(async () => {})

function setup(initial: { conferenceId?: string; contextKey?: string; autoRefresh?: boolean } = {}) {
  const src = controlledSource()
  const hook = renderHook((props: { conferenceId: string; contextKey: string }) =>
    useContentSnapshot({ source: src.getter, autoRefresh: initial.autoRefresh ?? true, ...props }),
  { initialProps: { conferenceId: initial.conferenceId ?? 'conf-a', contextKey: initial.contextKey ?? 'anonymous' } })
  return { src, hook }
}

describe('public content refresh', () => {
  it('loads on mount, then refreshes about every 60 seconds while visible without a loading state', async () => {
    const { src, hook } = setup()
    await flush()
    expect(hook.result.current.status).toBe('loading')
    await src.respond('v1')
    expect(hook.result.current.index?.content.welcomeMessage).toBe('v1')
    expect(src.calls()).toBe(1)

    await act(async () => vi.advanceTimersByTime(60_000))
    expect(src.calls()).toBe(2)
    expect(hook.result.current.status).toBe('ready')
    expect(hook.result.current.refreshing).toBe(true)
    expect(hook.result.current.index?.content.welcomeMessage).toBe('v1')
    await src.respond('v2')
    expect(hook.result.current.index?.content.welcomeMessage).toBe('v2')
    expect(hook.result.current.refreshing).toBe(false)
  })

  it('does not poll a hidden tab and refreshes on return when the content is stale', async () => {
    const { src } = setup()
    await flush()
    await src.respond('v1')
    setVisibility('hidden')
    await act(async () => vi.advanceTimersByTime(180_000))
    expect(src.calls()).toBe(1)
    setVisibility('visible')
    await flush()
    expect(src.calls()).toBe(2)
  })

  it('does not refresh on return when the content is still fresh', async () => {
    const { src } = setup()
    await flush()
    await src.respond('v1')
    setVisibility('hidden')
    await act(async () => vi.advanceTimersByTime(10_000))
    setVisibility('visible')
    await flush()
    expect(src.calls()).toBe(1)
  })

  it('refreshes when connectivity returns and on request, never overlapping', async () => {
    const { src, hook } = setup()
    await flush()
    await src.respond('v1')
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    expect(src.calls()).toBe(2)
    await act(async () => hook.result.current.refresh())
    await act(async () => hook.result.current.refresh())
    expect(src.calls()).toBe(2)
    await src.respond('v2')
    await act(async () => hook.result.current.refresh())
    expect(src.calls()).toBe(3)
  })

  it('keeps the last valid content after a failed refresh, marks it stale and recovers on retry', async () => {
    const { src, hook } = setup()
    await flush()
    await src.respond('v1')
    const updated = hook.result.current.lastUpdated
    await act(async () => hook.result.current.refresh())
    await src.fail()
    expect(hook.result.current).toMatchObject({ status: 'ready', stale: true, lastUpdated: updated })
    expect(hook.result.current.index?.content.welcomeMessage).toBe('v1')
    await act(async () => hook.result.current.refresh())
    await src.respond('v2')
    expect(hook.result.current.stale).toBe(false)
    expect(hook.result.current.index?.content.welcomeMessage).toBe('v2')
  })

  it('reports an initial failure as an error, not as empty content', async () => {
    const { src, hook } = setup()
    await flush()
    await src.fail()
    expect(hook.result.current).toMatchObject({ status: 'error', index: null })
  })

  it('removes content when a successful response shows the conference is no longer public', async () => {
    const { src, hook } = setup()
    await flush()
    await src.respond('v1')
    await act(async () => hook.result.current.refresh())
    await src.fail(new ConferenceUnavailableError())
    expect(hook.result.current).toMatchObject({ status: 'unavailable', index: null })
  })

  it('ignores a late response from the previous conference', async () => {
    const { src, hook } = setup()
    await flush()
    hook.rerender({ conferenceId: 'conf-b', contextKey: 'anonymous' })
    await flush()
    await src.respond('from conference B', 1)
    await src.respond('late from conference A', 0)
    expect(hook.result.current.index?.content.conferenceId).toBe('conf-b')
    expect(hook.result.current.index?.content.welcomeMessage).toBe('from conference B')
  })

  it('ignores a response requested under a previous user context and reloads', async () => {
    const { src, hook } = setup()
    await flush()
    await src.respond('v1')
    await act(async () => hook.result.current.refresh())
    hook.rerender({ conferenceId: 'conf-a', contextKey: 'user-2' })
    await flush()
    expect(src.calls()).toBe(3)
    // Existing public content stays on screen while the new context loads.
    expect(hook.result.current.index?.content.welcomeMessage).toBe('v1')
    await src.respond('stale context', 1)
    expect(hook.result.current.index?.content.welcomeMessage).toBe('v1')
    await src.respond('current context', 2)
    expect(hook.result.current.index?.content.welcomeMessage).toBe('current context')
  })

  it('does not poll when automatic refresh is off (prototype mode)', async () => {
    const { src } = setup({ autoRefresh: false })
    await flush()
    await src.respond('v1')
    await act(async () => vi.advanceTimersByTime(300_000))
    expect(src.calls()).toBe(1)
  })
})
