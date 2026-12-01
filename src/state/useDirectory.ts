import { useEffect, useState } from 'react'
import { useConference } from '../conference/context'
import { prototypeDataSource } from '../data/dataSource'
import type { AttendeeProfile } from '../data/types'
import { useDemoAuth, useOwnProfile } from './contexts'

/** Loads directory profiles visible to the current (simulated) viewer. */
export function useDirectory(): { status: 'loading' | 'guest' | 'ok'; profiles: AttendeeProfile[] } {
  const conference = useConference()
  const { user } = useDemoAuth()
  const { profile } = useOwnProfile()
  const [result, setResult] = useState<{ key: string; status: 'guest' | 'ok'; profiles: AttendeeProfile[] } | null>(null)
  const key = `${conference.id}:${user?.id ?? 'guest'}:${JSON.stringify(profile)}`

  useEffect(() => {
    let active = true
    prototypeDataSource
      .listDirectory(conference.id, user ? { kind: 'attendee', userId: user.id, ownProfile: profile } : { kind: 'guest' })
      .then((r) => {
        if (!active) return
        setResult(r.status === 'ok' ? { key, status: 'ok', profiles: r.profiles } : { key, status: 'guest', profiles: [] })
      })
    return () => {
      active = false
    }
  }, [conference.id, user, profile, key])

  if (!user) return { status: 'guest', profiles: [] }
  if (!result || result.key !== key) return { status: 'loading', profiles: [] }
  return { status: result.status, profiles: result.profiles }
}

