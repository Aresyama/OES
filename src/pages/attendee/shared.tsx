import { ArrowLeft, SearchX } from 'lucide-react'
import { Link } from 'react-router'
import { ButtonLink } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/States'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

export function BackLink({ to, label, state }: { to: string; label: string; state?: unknown }) {
  return (
    <Link
      to={to}
      state={state}
      className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-button font-semibold text-brand hover:underline"
    >
      <ArrowLeft aria-hidden="true" size={18} />
      {label}
    </Link>
  )
}

export function EntityNotFound({ title, description, backTo, backLabel }: { title: string; description: string; backTo: string; backLabel: string }) {
  useDocumentTitle(title)
  return (
    <EmptyState
      headingLevel={1}
      icon={<SearchX size={24} />}
      title={title}
      description={description}
      action={<ButtonLink to={backTo}>{backLabel}</ButtonLink>}
    />
  )
}
