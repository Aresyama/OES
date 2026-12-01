import { useId, type InputHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'
import { Field } from './Field'
import { controlClasses, fieldDescribedBy } from './fieldStyles'

interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string
  hideLabel?: boolean
  hint?: string
  error?: string
}

export function TextInput({ label, hideLabel, hint, error, required, className, ...rest }: TextInputProps) {
  const id = useId()
  return (
    <Field id={id} label={label} hideLabel={hideLabel} hint={hint} error={error} required={required}>
      <input
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={fieldDescribedBy(id, hint, error)}
        className={cn(controlClasses, className)}
        {...rest}
      />
    </Field>
  )
}
