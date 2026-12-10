import { serviceProblem } from '../../content/serviceCopy'
import { useParams } from 'react-router'
import { ConferenceContext } from '../../conference/context'
import { brandingToCssVariables } from '../../conference/theme'
import { useConferenceBySlug } from '../../conference/useConferenceBySlug'
import { ConferenceNotFoundPage } from '../../pages/StandaloneNotFoundPage'
import { ConferenceProviders } from '../../state/ConferenceProviders'
import { ErrorState, LoadingState } from '../ui/States'
import { AppShell } from './AppShell'
import { OFFLINE_MAX_AGE_DAYS } from '../../offline/policy'

export const OFFLINE_UNAVAILABLE_TITLE = "You're offline"
export const OFFLINE_UNAVAILABLE_TEXT = "Conference information isn't available offline yet. Connect to the internet to load the conference."
export const OFFLINE_EXPIRED_TEXT = `The conference information saved on this device is more than ${OFFLINE_MAX_AGE_DAYS} days old, so it is no longer shown. Connect to the internet to load the conference.`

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
          title={lookup.offlineCopy ? OFFLINE_UNAVAILABLE_TITLE : serviceProblem().title}
          description={
            lookup.offlineCopy === 'none'
              ? OFFLINE_UNAVAILABLE_TEXT
              : lookup.offlineCopy === 'expired'
                ? OFFLINE_EXPIRED_TEXT
                : serviceProblem().description
          }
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
        <ConferenceProviders conference={conference} offline={lookup.offline}>
          <AppShell conference={conference} />
        </ConferenceProviders>
      </div>
    </ConferenceContext.Provider>
  )
}
