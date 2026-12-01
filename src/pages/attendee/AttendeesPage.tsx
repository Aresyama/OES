import { Users } from 'lucide-react'
import { PageHeader } from '../../components/ui/Headers'
import { EmptyState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { pageCopy } from '../../content/pageCopy'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

export function AttendeesPage() {
  const conference = useConference()
  const copy = pageCopy.attendees
  useDocumentTitle(copy.title, conference.shortName)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={copy.title} description={copy.description} />
      <EmptyState icon={<Users size={24} />} title={copy.emptyTitle} description={copy.emptyDescription} />
    </div>
  )
}
