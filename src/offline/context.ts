import { createContext, useContext } from 'react'

/**
 * - checking: reading this device's saved copy.
 * - none: nothing saved for this conference.
 * - saved: a usable saved copy exists (savedAt).
 * - expired: a saved copy is older than the offline limit and is not shown until refreshed online.
 * - unsupported: this browser cannot store it (private browsing, storage disabled).
 */
export type OfflineSaveStatus = 'checking' | 'none' | 'saved' | 'expired' | 'unsupported'

export type OfflineSaveError = 'failed' | 'storage' | 'unavailable' | 'offline'

export interface OfflineValue {
  status: OfflineSaveStatus
  savedAt: Date | null
  busy: boolean
  /** The last save or refresh attempt failed; an existing saved copy is kept unchanged. */
  error: OfflineSaveError | null
  /** Saves (or refreshes) the public information. Resolves true only after it is stored. */
  save: () => Promise<boolean>
  remove: () => Promise<void>
}

export const OfflineContext = createContext<OfflineValue | null>(null)

export function useOffline(): OfflineValue {
  const value = useContext(OfflineContext)
  if (!value) throw new Error('Offline is not available outside its provider')
  return value
}
