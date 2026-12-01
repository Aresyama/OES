import { cn } from '../../lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'md' | 'sm'

const base =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-button font-semibold transition-colors ' +
  'disabled:cursor-not-allowed disabled:border-disabled-border disabled:bg-disabled-bg disabled:text-disabled-text ' +
  'aria-disabled:cursor-not-allowed aria-disabled:border-disabled-border aria-disabled:bg-disabled-bg aria-disabled:text-disabled-text'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-on-primary hover:bg-primary-hover active:bg-primary-active',
  secondary:
    'border border-border-strong bg-surface text-brand hover:bg-hover active:bg-selected',
  ghost: 'text-brand hover:bg-hover active:bg-selected',
  danger:
    'bg-error text-white hover:bg-[color-mix(in_oklab,var(--color-error)_85%,black)] active:bg-[color-mix(in_oklab,var(--color-error)_75%,black)]',
}

const sizes: Record<ButtonSize, string> = {
  md: 'px-5 text-[0.9375rem]',
  sm: 'px-3.5 text-sm',
}

export function buttonClasses(options: {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  className?: string
}): string {
  const { variant = 'primary', size = 'md', fullWidth = false, className } = options
  return cn(base, variants[variant], sizes[size], fullWidth && 'w-full', className)
}
