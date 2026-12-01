/**
 * Browser persistence for FICTIONAL PROTOTYPE DATA ONLY. localStorage is not
 * secure: never store real personal information here.
 */
const PREFIX = 'conferenceapp:prototype:v1'

export function storageKey(...parts: string[]): string {
  return [PREFIX, ...parts].join(':')
}

export function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage unavailable or full; prototype continues in memory.
  }
}

export function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Ignore.
  }
}
