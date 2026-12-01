import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> {
  label: ReactNode
  description?: ReactNode
}

export function Checkbox({ label, description, ...rest }: CheckboxProps) {
  const id = useId()
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        aria-describedby={description ? `${id}-description` : undefined}
        className="mt-0.5 size-6 shrink-0 cursor-pointer rounded accent-[var(--brand-primary)] disabled:cursor-not-allowed"
        {...rest}
      />
      <div className="flex min-w-0 flex-col gap-1">
        <label htmlFor={id} className="cursor-pointer text-label">
          {label}
        </label>
        {description && (
          <p id={`${id}-description`} className="text-meta">
            {description}
          </p>
        )}
      </div>
    </div>
  )
}
