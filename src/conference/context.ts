import { createContext, useContext } from 'react'
import type { ConferenceConfig } from './types'

export const ConferenceContext = createContext<ConferenceConfig | null>(null)

export function useConference(): ConferenceConfig {
  const conference = useContext(ConferenceContext)
  if (!conference) throw new Error('useConference must be used inside a conference route')
  return conference
}
