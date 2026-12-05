/**
 * Navigation state for transitions that must never wait for an unsaved-changes
 * confirmation (sign-out and other account or security transitions).
 */
export const bypassUnsavedGuard = { bypassUnsavedGuard: true } as const

export const bypassesUnsavedGuard = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && (state as Record<string, unknown>).bypassUnsavedGuard === true
