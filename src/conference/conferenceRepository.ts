import { mockConferences } from './mockConferences'
import type { ConferenceConfig } from './types'

export function getConferenceBySlug(slug: string | undefined): ConferenceConfig | null {
  if (!slug) return null
  const normalized = slug.toLowerCase()
  return mockConferences.find((conference) => conference.slug === normalized) ?? null
}
