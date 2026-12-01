import { Search } from 'lucide-react'
import { useId, type InputHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'
import { Field } from './Field'
import { controlClasses, fieldDescribedBy } from './fieldStyles'

interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> {
  label: string
  hideLabel?: boolean
  hint?: string
}

export function SearchInput({ label, hideLabel = true, hint, className, ...rest }: SearchInputProps) {
  const id = useId()
  return (
    <Field id={id} label={label} hideLabel={hideLabel} hint={hint}>
      <div className="relative">
        <Search
          aria-hidden="true"
          size={18}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-secondary"
        />
        <input
          id={id}
          type="search"
          aria-describedby={fieldDescribedBy(id, hint)}
          className={cn(controlClasses, 'pl-10', className)}
          {...rest}
        />
      </div>
    </Field>
  )
}
