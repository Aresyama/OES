import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export type BadgeTone = 'neutral' | 'brand' | 'accent' | 'success' | 'warning' | 'error' | 'info'

const tones: Record<BadgeTone, string> = {
  neutral: 'border-border bg-disabled-bg text-text',
  brand: 'border-transparent bg-brand-subtle text-brand',
  accent: 'border-transparent bg-brand-accent text-on-accent',
  success: 'border-success-border bg-success-bg text-success',
  warning: 'border-warning-border bg-warning-bg text-warning',
  error: 'border-error-border bg-error-bg text-error',
  info: 'border-info-border bg-info-bg text-info',
}

interface BadgeProps {
  tone?: BadgeTone
  icon?: ReactNode
  children: ReactNode
  className?: string
}

export function Badge({ tone = 'neutral', icon, children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-pill border px-2.5 py-0.5 text-small font-semibold [overflow-wrap:anywhere]',
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  )
}
