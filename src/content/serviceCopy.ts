/**
 * Copy for when conference services cannot be reached (Phase 014). A device
 * that reports itself offline gets connection advice; otherwise the backend is
 * treated as temporarily unavailable (for example a paused or overloaded
 * Supabase project), never as missing data.
 */
export const serviceCopy = {
  unavailableTitle: 'Conference services are temporarily unavailable',
  unavailableText: 'Conference services are temporarily unavailable. Please try again shortly.',
  offlineTitle: "You're offline",
  offlineText: 'Connect to the internet and try again.',
} as const

export function serviceProblem(): { title: string; description: string } {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  return offline
    ? { title: serviceCopy.offlineTitle, description: serviceCopy.offlineText }
    : { title: serviceCopy.unavailableTitle, description: serviceCopy.unavailableText }
}
