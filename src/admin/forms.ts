import type { SelectOption } from '../components/ui/Select'
import type { AssetKind } from './fileChecks'
import { contrastRatio, fieldMessages, isEmail, isHexColor, isIsoDate, isHttpUrl } from './validation'

export type FieldKind = 'text' | 'textarea' | 'url' | 'email' | 'integer' | 'decimal' | 'checkbox' | 'select' | 'color' | 'date' | 'time' | 'asset'

export interface FieldDef {
  name: string
  label: string
  kind: FieldKind
  required?: boolean
  max?: number
  hint?: string
  options?: readonly SelectOption[]
  placeholder?: string
  assetKind?: AssetKind
  /** Suggestions offered while typing (text fields). */
  suggestions?: readonly string[]
  min?: number
  maxValue?: number
  /** Color fields: minimum WCAG contrast against a fixed color the app pairs it with. */
  contrast?: { against: string; min: number; message: string }
  /** Show only when this returns true for the current values. */
  visible?: (values: FormValues) => boolean
}

export type FormValues = Record<string, string | boolean>

export const emptyValue = (kind: FieldKind) => (kind === 'checkbox' ? false : '')

/** Database row -> form values (strings and booleans only). */
export function toFormValues(fields: readonly FieldDef[], row: Record<string, unknown> | null, defaults: FormValues = {}): FormValues {
  const values: FormValues = {}
  for (const field of fields) {
    const raw = row ? row[field.name] : defaults[field.name]
    if (field.kind === 'checkbox') values[field.name] = Boolean(raw ?? defaults[field.name] ?? false)
    else values[field.name] = raw === null || raw === undefined ? String(defaults[field.name] ?? '') : String(raw)
  }
  return values
}

/** Form values -> database values (trimmed; empty optional values become null). */
export function fromFormValues(fields: readonly FieldDef[], values: FormValues): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const field of fields) {
    const value = values[field.name]
    if (field.kind === 'checkbox') out[field.name] = Boolean(value)
    else {
      const text = String(value ?? '').trim()
      if (field.kind === 'integer') out[field.name] = text === '' ? null : Number.parseInt(text, 10)
      else if (field.kind === 'decimal') out[field.name] = text === '' ? null : Number(text)
      else if (field.kind === 'color') out[field.name] = text === '' ? null : text.toUpperCase()
      else out[field.name] = text === '' ? null : text
    }
  }
  return out
}

export function validateFields(fields: readonly FieldDef[], values: FormValues): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const field of fields) {
    if (field.visible && !field.visible(values)) continue
    if (field.kind === 'checkbox') continue
    const text = String(values[field.name] ?? '').trim()
    if (!text) {
      if (field.required) errors[field.name] = fieldMessages.required
      continue
    }
    if (field.max && text.length > field.max) errors[field.name] = fieldMessages.tooLong(field.max)
    else if (field.kind === 'url' && !isHttpUrl(text)) errors[field.name] = fieldMessages.url
    else if (field.kind === 'email' && !isEmail(text)) errors[field.name] = fieldMessages.email
    else if (field.kind === 'color' && !isHexColor(text)) errors[field.name] = fieldMessages.color
    else if (field.kind === 'color' && field.contrast && contrastRatio(text, field.contrast.against) < field.contrast.min) {
      errors[field.name] = field.contrast.message
    }
    else if (field.kind === 'date' && !isIsoDate(text)) errors[field.name] = fieldMessages.date
    else if (field.kind === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) errors[field.name] = 'Enter a time such as 09:30.'
    else if (field.kind === 'integer' && !/^-?\d+$/.test(text)) errors[field.name] = 'Enter a whole number.'
    else if (field.kind === 'decimal' && Number.isNaN(Number(text))) errors[field.name] = fieldMessages.number
    else if ((field.kind === 'integer' || field.kind === 'decimal') && field.min !== undefined && Number(text) < field.min) {
      errors[field.name] = `Enter ${field.min} or more.`
    } else if ((field.kind === 'integer' || field.kind === 'decimal') && field.maxValue !== undefined && Number(text) > field.maxValue) {
      errors[field.name] = `Enter ${field.maxValue} or less.`
    }
  }
  return errors
}

