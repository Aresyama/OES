import { useCallback, useSyncExternalStore } from 'react'
import { readJson, removeKey, writeJson } from '../lib/storage'

/**
 * Tiny synchronous store over localStorage, shared by every component that
 * reads the same key, so all views update together. Prototype data only.
 */
const cache = new Map<string, unknown>()
const listeners = new Set<() => void>()
const MISSING = Symbol('missing')

function notify() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getStoredValue<T>(key: string): T | null {
  if (!cache.has(key)) cache.set(key, readJson<T>(key) ?? MISSING)
  const value = cache.get(key)
  return value === MISSING ? null : (value as T)
}

export function setStoredValue<T>(key: string, value: T | null): void {
  if (value === null) {
    removeKey(key)
    cache.set(key, MISSING)
  } else {
    writeJson(key, value)
    cache.set(key, value)
  }
  notify()
}

/** Clears the in-memory cache (tests and full resets). */
export function resetStoreCache(): void {
  cache.clear()
  notify()
}

export function useStoredValue<T>(key: string | null): [T | null, (value: T | null) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => (key ? getStoredValue<T>(key) : null),
    () => null,
  )
  const set = useCallback((next: T | null) => {
    if (key) setStoredValue(key, next)
  }, [key])
  return [value, set]
}
