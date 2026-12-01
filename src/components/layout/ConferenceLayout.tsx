import { useParams } from 'react-router'
import { getConferenceBySlug } from '../../conference/conferenceRepository'
import { ConferenceContext } from '../../conference/context'
import { brandingToCssVariables } from '../../conference/theme'
import { ConferenceNotFoundPage } from '../../pages/StandaloneNotFoundPage'
import { ConferenceProviders } from '../../state/ConferenceProviders'
import { AppShell } from './AppShell'

/** Resolves the conference from the URL slug, applies its branding and conference-scoped state. */
export function ConferenceLayout() {
  const { conferenceSlug } = useParams()
  const conference = getConferenceBySlug(conferenceSlug)

  if (!conference) return <ConferenceNotFoundPage />

  return (
    <ConferenceContext.Provider value={conference}>
      <div style={brandingToCssVariables(conference.branding)} data-conference={conference.slug} className="min-h-dvh bg-bg">
        <ConferenceProviders conference={conference}>
          <AppShell conference={conference} />
        </ConferenceProviders>
      </div>
    </ConferenceContext.Provider>
  )
}
