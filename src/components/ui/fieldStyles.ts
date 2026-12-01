export const controlClasses =
  'min-h-11 w-full rounded-input border border-border-strong bg-surface px-3 text-body text-text ' +
  'placeholder:text-text-secondary hover:border-text ' +
  'aria-invalid:border-error aria-invalid:border-2 ' +
  'disabled:cursor-not-allowed disabled:border-disabled-border disabled:bg-disabled-bg disabled:text-disabled-text'

export function fieldDescribedBy(id: string, hint?: string, error?: string): string | undefined {
  const ids = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean)
  return ids.length ? ids.join(' ') : undefined
}
