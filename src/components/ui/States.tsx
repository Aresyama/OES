import { CircleAlert, LoaderCircle, RotateCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Button } from './Button'

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: ReactNode
  action?: ReactNode
  headingLevel?: 1 | 2 | 3
  className?: string
}

export function EmptyState({ icon, title, description, action, headingLevel = 2, className }: EmptyStateProps) {
  const Heading = headingLevel === 1 ? 'h1' : headingLevel === 2 ? 'h2' : 'h3'
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-card border border-dashed border-border-strong/40 bg-surface px-6 py-10 text-center',
        className,
      )}
    >
      {icon && (
        <div className="flex size-12 items-center justify-center rounded-full bg-brand-subtle text-brand" aria-hidden="true">
          {icon}
        </div>
      )}
      <Heading className="text-section-heading">{title}</Heading>
      {description && <p className="max-w-sm text-secondary">{description}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  )
}

export function LoadingState({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-10 text-secondary">
      <LoaderCircle aria-hidden="true" size={22} className="animate-spin text-brand motion-reduce:animate-none" />
      <span>{label}</span>
    </div>
  )
}

interface ErrorStateProps {
  title?: string
  description?: ReactNode
  onRetry?: () => void
  retryLabel?: string
}

export function ErrorState({
  title = 'Something went wrong',
  description = 'Please try again.',
  onRetry,
  retryLabel = 'Try again',
}: ErrorStateProps) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-card border border-error-border bg-error-bg px-6 py-8 text-center">
      <CircleAlert aria-hidden="true" size={28} className="text-error" />
      <p className="text-section-heading text-error">{title}</p>
      <div className="text-body text-text">{description}</div>
      {onRetry && (
        <Button variant="secondary" icon={<RotateCw aria-hidden="true" size={18} />} onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-button bg-disabled-bg motion-reduce:animate-none', className)}
    />
  )
}
