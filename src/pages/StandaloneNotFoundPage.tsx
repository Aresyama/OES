import { SearchX } from 'lucide-react'
import { ButtonLink } from '../components/ui/Button'
import { EmptyState } from '../components/ui/States'
import { appConfig } from '../config/appConfig'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

interface StandaloneNotFoundPageProps {
  title: string
  description: string
}

function StandaloneNotFoundPage({ title, description }: StandaloneNotFoundPageProps) {
  useDocumentTitle(title, appConfig.productName)
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-10">
      <EmptyState
        className="w-full max-w-md"
        headingLevel={1}
        icon={<SearchX size={24} />}
        title={title}
        description={description}
        action={<ButtonLink to="/">Go to the home page</ButtonLink>}
      />
    </main>
  )
}

export function ConferenceNotFoundPage() {
  return (
    <StandaloneNotFoundPage
      title="Conference not found"
      description="We couldn't find a conference at this address. Check the link and try again."
    />
  )
}

export function RootNotFoundPage() {
  return <StandaloneNotFoundPage title="Page not found" description="The page you requested does not exist." />
}

/** The conference was public earlier but a successful response shows it no longer is. */
export function ConferenceUnavailable() {
  return (
    <StandaloneNotFoundPage
      title="Conference unavailable"
      description="This conference is not currently available. Check the link or try again later."
    />
  )
}
