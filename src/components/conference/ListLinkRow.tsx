import { ChevronRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

interface ListLinkRowProps {
  to: string
  label: string
  icon?: LucideIcon
  description?: ReactNode
  trailing?: ReactNode
}

/** Full-width navigation row for lists inside cards. */
export function ListLinkRow({ to, label, icon: Icon, description, trailing }: ListLinkRowProps) {
  return (
    <Link to={to} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-hover">
      {Icon && <Icon aria-hidden="true" size={20} className="shrink-0 text-brand-secondary" />}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body font-medium text-text">{label}</span>
        {description && <span className="text-meta">{description}</span>}
      </span>
      {trailing}
      <ChevronRight aria-hidden="true" size={18} className="shrink-0 text-text-secondary" />
    </Link>
  )
}
