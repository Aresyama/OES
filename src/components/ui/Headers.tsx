import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface PageHeaderProps {
  title: string
  description?: ReactNode
  eyebrow?: ReactNode
  action?: ReactNode
}

export function PageHeader({ title, description, eyebrow, action }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1.5">
        {eyebrow}
        <h1 className="text-page-title break-words">{title}</h1>
        {description && <p className="text-secondary">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  )
}

interface SectionHeaderProps {
  title: string
  id?: string
  description?: ReactNode
  action?: ReactNode
  level?: 2 | 3
  className?: string
}

export function SectionHeader({ title, id, description, action, level = 2, className }: SectionHeaderProps) {
  const Heading = level === 2 ? 'h2' : 'h3'
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <div className="flex min-w-0 flex-col gap-1">
        <Heading id={id} className={level === 2 ? 'text-section-heading' : 'text-card-heading'}>
          {title}
        </Heading>
        {description && <p className="text-secondary">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
