import { SearchX } from 'lucide-react'
import { ButtonLink } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { conferencePath } from '../../conference/paths'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

export function NotFoundPage() {
  const conference = useConference()
  useDocumentTitle('Page not found', conference.shortName)

  return (
    <EmptyState
      headingLevel={1}
      icon={<SearchX size={24} />}
      title="Page not found"
      description="The page you requested does not exist."
      action={<ButtonLink to={conferencePath(conference.slug)}>Back to home</ButtonLink>}
    />
  )
}
