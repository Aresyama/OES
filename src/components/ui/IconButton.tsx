import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  /** Accessible name; required because the button has no visible text. */
  label: string
  icon: ReactNode
  variant?: 'ghost' | 'secondary'
}

export function IconButton({ label, icon, variant = 'ghost', className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-button text-brand transition-colors',
        'hover:bg-hover active:bg-selected disabled:cursor-not-allowed disabled:text-disabled-text disabled:hover:bg-transparent',
        variant === 'secondary' && 'border border-border-strong bg-surface',
        className,
      )}
      {...rest}
    >
      {icon}
    </button>
  )
}
