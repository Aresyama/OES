import { useEffect } from 'react'

/**
 * Work that an application update must not interrupt: unsaved forms, uploads,
 * import previews and commits, and other in-flight changes. Components
 * register while the work is active; "Update now" waits until none remain.
 * In memory only.
 */
const active = new Set<symbol>()

export function hasUnsavedWork(): boolean {
  return active.size > 0
}

/** Registers unsaved or in-progress work while `when` is true. */
export function useUnsavedWork(when: boolean): void {
  useEffect(() => {
    if (!when) return
    const token = Symbol('unsaved-work')
    active.add(token)
    return () => {
      active.delete(token)
    }
  }, [when])
}
