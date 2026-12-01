import { Bookmark } from 'lucide-react'
import { ButtonLink } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/Headers'
import { EmptyState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { conferencePath } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

export function MyAgendaPage() {
  const conference = useConference()
  const copy = pageCopy.myAgenda
  useDocumentTitle(copy.title, conference.shortName)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={copy.title} />
      <EmptyState
        icon={<Bookmark size={24} />}
        title={copy.emptyTitle}
        description={copy.emptyDescription}
        action={<ButtonLink to={conferencePath(conference.slug, 'schedule')}>{copy.emptyAction}</ButtonLink>}
      />
    </div>
  )
}
