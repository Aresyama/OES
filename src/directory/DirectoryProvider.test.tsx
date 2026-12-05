import { act, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ConferenceDataSource, DirectoryResult, DirectoryViewer } from '../data/dataSource'
import type { AttendeeProfile } from '../data/types'
import { useDirectory } from '../state/contexts'
import { DIRECTORY_MAX_STALE_MS, DIRECTORY_REFRESH_MS, DirectoryProvider, type DirectoryEligibility } from './DirectoryProvider'

const person = (id: string, firstName: string): AttendeeProfile => ({
  id,
  conferenceId: 'c1',
  firstName,
  lastName: 'Example',
  organization: null,
  title: null,
  bio: null,
  interests: [],
  websiteUrl: null,
  linkedinUrl: null,
  publicEmail: null,
  showPublicEmail: false,
  directoryOptIn: true,
})

function Viewer() {
  const d = useDirectory()
  const { watch } = d
  useEffect(() => watch(), [watch])
  return (
    <p data-testid="out">
      {d.status}|{d.profiles.map((p) => p.firstName).join(',')}|{d.stale ? 'stale' : 'fresh'}
    </p>
  )
}

const out = () => screen.getByTestId('out').textContent

function setup() {
  const queue: Array<{ resolve: (r: DirectoryResult) => void; reject: (e: unknown) => void; conferenceId: string }> = []
  const source: ConferenceDataSource = {
    loadContent: vi.fn(),
    listDirectory: vi.fn(
      (conferenceId: string) =>
        new Promise<DirectoryResult>((resolve, reject) => {
          queue.push({ resolve, reject, conferenceId })
        }),
    ),
    getDirectoryProfile: vi.fn(),
  }
  const onDenied = vi.fn()
  const view = (props: { conferenceId?: string; userId?: string | null; eligibility?: DirectoryEligibility; version?: number } = {}) => {
    const { conferenceId = 'c1', userId = 'u1', eligibility = 'eligible', version = 0 } = props
    const viewer: DirectoryViewer = userId ? { kind: 'attendee', userId, ownProfile: null } : { kind: 'guest' }
    return (
      <DirectoryProvider source={() => source} conferenceId={conferenceId} viewer={viewer} eligibility={eligibility} ownVersion={version} onDenied={onDenied}>
        <Viewer />
      </DirectoryProvider>
    )
  }
  const settle = async (profiles: AttendeeProfile[] | 'fail' | 'denied') => {
    const next = queue.shift()!
    await act(async () => {
      if (profiles === 'fail') next.reject(new Error('offline'))
      else if (profiles === 'denied') next.resolve({ status: 'requires-verified-attendee' })
      else next.resolve({ status: 'ok', profiles })
    })
    return next
  }
  return { source, queue, onDenied, view, settle }
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('DirectoryProvider', () => {
  it('loads on entry, refreshes every minute while open and never overlaps requests', async () => {
    const t = setup()
    render(t.view())
    expect(out()).toBe('checking||fresh')
    await t.settle([person('a', 'Avery')])
    expect(out()).toBe('ready|Avery|fresh')
    await act(async () => vi.advanceTimersByTime(DIRECTORY_REFRESH_MS))
    expect(t.source.listDirectory).toHaveBeenCalledTimes(2)
    // The next tick and a reconnect while a load is pending do not start another request.
    await act(async () => window.dispatchEvent(new Event('online')))
    expect(t.source.listDirectory).toHaveBeenCalledTimes(2)
    await t.settle([person('a', 'Avery'), person('b', 'Blake')])
    expect(t.source.listDirectory).toHaveBeenCalledTimes(3)
    await t.settle([person('b', 'Blake')])
    expect(out()).toBe('ready|Blake|fresh')
  })

  it('keeps results after a failed refresh only for a limited time', async () => {
    const t = setup()
    render(t.view())
    await t.settle([person('a', 'Avery')])
    await act(async () => window.dispatchEvent(new Event('online')))
    await t.settle('fail')
    expect(out()).toBe('ready|Avery|stale')
    await act(async () => vi.advanceTimersByTime(DIRECTORY_MAX_STALE_MS + 1_000))
    await t.settle('fail')
    expect(out()).toBe('error||fresh')
  })

  it('a first failure is an error, never an empty directory', async () => {
    const t = setup()
    render(t.view())
    await t.settle('fail')
    expect(out()).toBe('error||fresh')
  })

  it('clears results immediately when eligibility is lost or uncertain', async () => {
    const t = setup()
    const { rerender } = render(t.view())
    await t.settle([person('a', 'Avery')])
    rerender(t.view({ eligibility: 'uncertain' }))
    expect(out()).toBe('error||fresh')
    rerender(t.view({ eligibility: 'ineligible' }))
    expect(out()).toBe('revoked||fresh')
  })

  it('treats a database denial as revoked access and asks for an access re-check', async () => {
    const t = setup()
    render(t.view())
    await t.settle('denied')
    expect(out()).toBe('revoked||fresh')
    expect(t.onDenied).toHaveBeenCalled()
  })

  it('discards responses for a previous account or conference', async () => {
    const t = setup()
    const { rerender } = render(t.view())
    await t.settle([person('a', 'Avery')])
    await act(async () => window.dispatchEvent(new Event('online')))
    rerender(t.view({ conferenceId: 'c2' }))
    expect(out()).toBe('checking||fresh')
    await t.settle([person('a', 'Avery')]) // late response for c1
    expect(out()).toBe('checking||fresh')
    rerender(t.view({ conferenceId: 'c2', userId: 'u2' }))
    const pending = t.queue.find((q) => q.conferenceId === 'c2')
    expect(pending).toBeDefined()
    expect(out()).toBe('checking||fresh')
    rerender(t.view({ userId: null }))
    expect(out()).toBe('guest||fresh')
  })

  it('refreshes after the viewer’s own directory profile changes', async () => {
    const t = setup()
    const { rerender } = render(t.view())
    await t.settle([])
    expect(out()).toBe('ready||fresh')
    rerender(t.view({ version: 1 }))
    expect(t.source.listDirectory).toHaveBeenCalledTimes(2)
  })
})
