import { useId, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Checkbox'
import { Select } from '../../components/ui/Select'
import { TextArea } from '../../components/ui/TextArea'
import { TextInput } from '../../components/ui/TextInput'
import { emptyValue, validateFields, type FieldDef, type FormValues } from '../forms'
import { isHexColor } from '../validation'
import { AssetField } from './AssetField'
import { UnsavedChangesGuard } from './common'
import { useUnsavedWork } from '../../pwa/unsavedWork'

interface FieldControlProps {
  field: FieldDef
  value: string | boolean
  error?: string
  onChange: (value: string | boolean) => void
  conferenceId: string
}

export function FieldControl({ field, value, error, onChange, conferenceId }: FieldControlProps) {
  const listId = useId()
  const common = { label: field.label, required: field.required, hint: field.hint, error, name: field.name }
  switch (field.kind) {
    case 'checkbox':
      return <Checkbox label={field.label} description={field.hint} checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
    case 'textarea':
      return <TextArea {...common} value={String(value)} maxLength={field.max} rows={5} onChange={(e) => onChange(e.target.value)} />
    case 'select':
      return (
        <Select
          {...common}
          options={field.options ?? []}
          placeholder={field.required ? 'Choose…' : 'None'}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
        />
      )
    case 'asset':
      return (
        <AssetField
          label={field.label}
          hint={field.hint}
          kind={field.assetKind ?? 'document'}
          conferenceId={conferenceId}
          value={String(value)}
          onChange={onChange}
        />
      )
    case 'color':
      return (
        <div className="flex items-end gap-3">
          <div className="grow">
            <TextInput {...common} value={String(value)} placeholder="#1A2B3C" maxLength={7} onChange={(e) => onChange(e.target.value)} />
          </div>
          <span
            aria-hidden="true"
            className="mb-1 size-10 shrink-0 rounded-button border border-border-strong"
            style={{ background: isHexColor(String(value)) ? String(value) : 'transparent' }}
          />
        </div>
      )
    default: {
      const type = field.kind === 'url' ? 'url' : field.kind === 'email' ? 'email' : field.kind === 'date' ? 'date' : field.kind === 'time' ? 'time' : 'text'
      const inputMode = field.kind === 'integer' ? 'numeric' : field.kind === 'decimal' ? 'decimal' : undefined
      return (
        <>
          <TextInput
            {...common}
            type={type}
            inputMode={inputMode}
            value={String(value)}
            maxLength={field.max}
            placeholder={field.placeholder}
            list={field.suggestions ? listId : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
          {field.suggestions && (
            <datalist id={listId}>
              {field.suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
        </>
      )
    }
  }
}

interface RecordFormProps {
  title: string
  fields: readonly FieldDef[]
  initial: FormValues
  conferenceId: string
  submitLabel?: string
  /** Additional checks beyond field rules; keyed by field name. */
  validate?: (values: FormValues) => Record<string, string>
  /** Resolves with an error message, or null when the server confirmed the save. */
  onSubmit: (values: FormValues) => Promise<string | null>
  onCancel: () => void
  /** Rendered under the fields (for related information). */
  children?: ReactNode
  /** Restores unsaved values after a conflict reload. */
  keepValues?: FormValues | null
}

/**
 * Accessible form with required indicators, inline validation, a single
 * in-flight save (duplicate submission protection), server-confirmed success
 * and unsaved-changes protection. Values stay in memory after a failure.
 */
export function RecordForm({ title, fields, initial, conferenceId, submitLabel = 'Save', validate, onSubmit, onCancel, children, keepValues }: RecordFormProps) {
  const headingId = useId()
  const [values, setValues] = useState<FormValues>(keepValues ?? initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const dirty = useMemo(() => fields.some((f) => values[f.name] !== initial[f.name]), [fields, values, initial])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const found = { ...validateFields(fields, values), ...(validate?.(values) ?? {}) }
    setErrors(found)
    if (Object.keys(found).length) {
      setFailure('Some fields need attention. Check the messages next to the fields.')
      return
    }
    setBusy(true)
    setFailure(null)
    try {
      const message = await onSubmit(values)
      if (message) setFailure(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form noValidate onSubmit={(e) => void submit(e)} aria-labelledby={headingId} className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 shadow-card md:p-5">
      <UnsavedChangesGuard when={dirty && !busy} />
      <BusyWork when={busy} />
      <h2 id={headingId} className="text-section-heading">
        {title}
      </h2>
      <p className="text-meta">
        Fields marked <span className="text-error">*</span> are required.
      </p>
      {fields
        .filter((f) => !f.visible || f.visible(values))
        .map((field) => (
          <FieldControl
            key={field.name}
            field={field}
            value={values[field.name] ?? emptyValue(field.kind)}
            error={errors[field.name]}
            conferenceId={conferenceId}
            onChange={(value) => setValues((prev) => ({ ...prev, [field.name]: value }))}
          />
        ))}
      {children}
      {failure && (
        <Alert tone="error" live>
          {failure}
        </Alert>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          {busy ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}

/** Registers an in-flight save so an application update waits for it. */
function BusyWork({ when }: { when: boolean }) {
  useUnsavedWork(when)
  return null
}
