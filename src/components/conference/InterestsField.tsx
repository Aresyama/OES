import { Check, Plus, X } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import { hasInterest, normalizeInterests, normalizeText, profileLimits } from '../../profile/profileFields'
import { Button } from '../ui/Button'
import { controlClasses } from '../ui/fieldStyles'

interface InterestsFieldProps {
  value: string[]
  onChange: (next: string[]) => void
  /** Suggestions from the conference's content configuration. */
  suggestions: readonly string[]
  error?: string
  disabled?: boolean
}

/** Selected interests, toggleable suggestions and a field for adding custom ones. */
export function InterestsField({ value, onChange, suggestions, error, disabled }: InterestsFieldProps) {
  const id = useId()
  const [custom, setCustom] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const full = value.length >= profileLimits.interestCount

  const add = (raw: string) => {
    const interest = normalizeText(raw)
    if (!interest) return
    if (interest.length > profileLimits.interestLength) {
      setNote(`Keep each interest to ${profileLimits.interestLength} characters or fewer.`)
      return
    }
    if (hasInterest(value, interest)) {
      setNote(`${interest} is already in your interests.`)
      setCustom('')
      return
    }
    if (full) {
      setNote(`You can choose up to ${profileLimits.interestCount} interests.`)
      return
    }
    onChange(normalizeInterests([...value, interest]))
    setCustom('')
    setNote(null)
  }
  const remove = (interest: string) => {
    onChange(value.filter((i) => i.toLocaleLowerCase() !== interest.toLocaleLowerCase()))
    setNote(null)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      add(custom)
    }
  }
  const describedBy = [`${id}-hint`, note && `${id}-note`, error && `${id}-error`].filter(Boolean).join(' ')

  return (
    <fieldset className="flex flex-col gap-3" aria-describedby={describedBy} disabled={disabled}>
      <legend className="text-label">Professional interests</legend>
      <p id={`${id}-hint`} className="text-meta">
        Optional. Choose up to {profileLimits.interestCount}. Selected: {value.length}.
      </p>

      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Selected interests">
          {value.map((interest) => (
            <li key={interest}>
              <button
                type="button"
                onClick={() => remove(interest)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-subtle px-3 text-label text-brand hover:bg-hover"
              >
                {interest}
                <X aria-hidden="true" size={16} />
                <span className="sr-only">: remove</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {suggestions.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-meta">Suggestions</p>
          <ul className="flex flex-wrap gap-2">
            {suggestions.map((s) => {
              const selected = hasInterest(value, s)
              return (
                <li key={s}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    disabled={!selected && full}
                    onClick={() => (selected ? remove(s) : add(s))}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 text-label hover:bg-hover aria-pressed:border-brand aria-pressed:bg-brand-subtle aria-pressed:text-brand disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {selected ? <Check aria-hidden="true" size={16} /> : <Plus aria-hidden="true" size={16} />}
                    {s}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-custom`} className="text-label">
          Add your own interest
        </label>
        <div className="flex gap-2">
          <input
            id={`${id}-custom`}
            className={controlClasses}
            value={custom}
            maxLength={profileLimits.interestLength + 20}
            autoComplete="off"
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <Button variant="secondary" className="shrink-0" onClick={() => add(custom)} disabled={!custom.trim()}>
            Add
          </Button>
        </div>
      </div>
      {note && (
        <p id={`${id}-note`} role="status" className="text-meta">
          {note}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-label text-error">
          {error}
        </p>
      )}
    </fieldset>
  )
}
