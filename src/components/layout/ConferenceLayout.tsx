import { useParams } from 'react-router'
import { ConferenceContext } from '../../conference/context'
import { brandingToCssVariables } from '../../conference/theme'
import { useConferenceBySlug } from '../../conference/useConferenceBySlug'
import { ConferenceNotFoundPage } from '../../pages/StandaloneNotFoundPage'
import { ConferenceProviders } from '../../state/ConferenceProviders'
import { ErrorState, LoadingState } from '../ui/States'
import { AppShell } from './AppShell'

/** Resolves the conference from the URL slug, applies its branding and conference-scoped state. */
export function ConferenceLayout() {
  const { conferenceSlug } = useParams()
  const lookup = useConferenceBySlug(conferenceSlug)

  if (lookup.status === 'loading') {
    return (
      <main className="mx-auto max-w-xl px-6 py-12">
        <LoadingState label="Loading conference" />
      </main>
    )
  }
  if (lookup.status === 'error') {
    return (
      <main className="mx-auto max-w-xl px-6 py-12">
        <ErrorState
          title="The conference could not be loaded"
          description="Check your connection and try again."
          onRetry={lookup.retry}
        />
      </main>
    )
  }
  if (lookup.status === 'not-found') return <ConferenceNotFoundPage />

  const { conference } = lookup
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
