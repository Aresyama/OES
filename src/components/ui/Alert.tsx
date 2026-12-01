import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export type AlertTone = 'info' | 'success' | 'warning' | 'error'

const tones: Record<AlertTone, { classes: string; icon: typeof Info; label: string }> = {
  info: { classes: 'border-info-border bg-info-bg text-info', icon: Info, label: 'Information' },
  success: { classes: 'border-success-border bg-success-bg text-success', icon: CircleCheck, label: 'Success' },
  warning: { classes: 'border-warning-border bg-warning-bg text-warning', icon: TriangleAlert, label: 'Warning' },
  error: { classes: 'border-error-border bg-error-bg text-error', icon: CircleAlert, label: 'Error' },
}

interface AlertProps {
  tone?: AlertTone
  title?: string
  children?: ReactNode
  /** Announce to screen readers when it appears (use for dynamic messages only). */
  live?: boolean
  className?: string
}

export function Alert({ tone = 'info', title, children, live = false, className }: AlertProps) {
  const { classes, icon: Icon, label } = tones[tone]
  const role = live ? (tone === 'error' ? 'alert' : 'status') : undefined
  return (
    <div role={role} className={cn('flex gap-3 rounded-card border p-4', classes, className)}>
      <Icon aria-hidden="true" size={20} className="mt-0.5 shrink-0" />
      <div className="flex min-w-0 flex-col gap-1">
        <span className="sr-only">{label}: </span>
        {title && <p className="text-card-heading">{title}</p>}
        {children && <div className="text-body text-text">{children}</div>}
      </div>
    </div>
  )
}
