import { useId, type TextareaHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'
import { Field } from './Field'
import { controlClasses, fieldDescribedBy } from './fieldStyles'

interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  label: string
  hint?: string
  error?: string
}

export function TextArea({ label, hint, error, required, className, rows = 4, ...rest }: TextAreaProps) {
  const id = useId()
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required}>
      <textarea
        id={id}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={fieldDescribedBy(id, hint, error)}
        className={cn(controlClasses, 'py-2.5', className)}
        {...rest}
      />
    </Field>
  )
}
