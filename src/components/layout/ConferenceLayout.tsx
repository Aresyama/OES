import { useParams } from 'react-router'
import { getConferenceBySlug } from '../../conference/conferenceRepository'
import { ConferenceContext } from '../../conference/context'
import { brandingToCssVariables } from '../../conference/theme'
import { ConferenceNotFoundPage } from '../../pages/StandaloneNotFoundPage'
import { AppShell } from './AppShell'

/** Resolves the conference from the URL slug and applies its branding tokens. */
export function ConferenceLayout() {
  const { conferenceSlug } = useParams()
  const conference = getConferenceBySlug(conferenceSlug)

  if (!conference) return <ConferenceNotFoundPage />

  return (
    <ConferenceContext.Provider value={conference}>
      <div style={brandingToCssVariables(conference.branding)} data-conference={conference.slug}>
        <AppShell conference={conference} />
      </div>
    </ConferenceContext.Provider>
  )
}
