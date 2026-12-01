import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface TabItem {
  id: string
  label: ReactNode
  /** Accessible name when label is not plain text. */
  ariaLabel?: string
  content: ReactNode
  disabled?: boolean
}

interface TabsProps {
  label: string
  items: readonly TabItem[]
  defaultSelectedId?: string
  /** Controlled mode: current tab and change handler. */
  selectedId?: string
  onSelect?: (id: string) => void
}

/** WAI-ARIA tabs with automatic activation and arrow/Home/End keys. */
export function Tabs({ label, items, defaultSelectedId, selectedId: controlledId, onSelect }: TabsProps) {
  const baseId = useId()
  const enabled = items.filter((item) => !item.disabled)
  const [internalId, setInternalId] = useState(defaultSelectedId ?? enabled[0]?.id)
  const selectedId = controlledId ?? internalId
  const setSelectedId = (id: string) => {
    if (controlledId === undefined) setInternalId(id)
    onSelect?.(id)
  }
  const tabRefs = useRef(new Map<string, HTMLButtonElement>())

  function select(id: string) {
    setSelectedId(id)
    tabRefs.current.get(id)?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = enabled.findIndex((item) => item.id === selectedId)
    const last = enabled.length - 1
    const target =
      event.key === 'ArrowRight' ? enabled[index === last ? 0 : index + 1]
      : event.key === 'ArrowLeft' ? enabled[index === 0 ? last : index - 1]
      : event.key === 'Home' ? enabled[0]
      : event.key === 'End' ? enabled[last]
      : undefined
    if (!target) return
    event.preventDefault()
    select(target.id)
  }

  const selected = items.find((item) => item.id === selectedId)

  return (
    <div>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="flex flex-wrap gap-x-1 border-b border-border"
      >
        {items.map((item) => {
          const isSelected = item.id === selectedId
          return (
            <button
              key={item.id}
              ref={(node) => {
                if (node) tabRefs.current.set(item.id, node)
                else tabRefs.current.delete(item.id)
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${item.id}`}
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${item.id}`}
              aria-label={item.ariaLabel}
              tabIndex={isSelected ? 0 : -1}
              disabled={item.disabled}
              onClick={() => setSelectedId(item.id)}
              className={cn(
                '-mb-px min-h-11 shrink-0 border-b-[3px] px-4 text-label whitespace-nowrap transition-colors',
                isSelected
                  ? 'border-brand font-semibold text-brand'
                  : 'border-transparent text-text-secondary hover:bg-hover hover:text-text',
                'disabled:cursor-not-allowed disabled:text-disabled-text',
              )}
            >
              {item.label}
            </button>
          )
        })}
      </div>
      {selected && (
        <div
          role="tabpanel"
          id={`${baseId}-panel-${selected.id}`}
          aria-labelledby={`${baseId}-tab-${selected.id}`}
          tabIndex={0}
          className="pt-4"
        >
          {selected.content}
        </div>
      )}
    </div>
  )
}
