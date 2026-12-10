const MFA_METHODS = new Set(['totp', 'phone', 'webauthn'])

/**
 * Time of the latest MFA verification in the access token's amr claim. Read
 * for the interface only (to prompt re-verification before the database
 * refuses administrator requests); the database checks the verified claim.
 */
export function mfaVerifiedAtFromToken(accessToken: string | undefined): number | null {
  try {
    const payload = accessToken?.split('.')[1]
    if (!payload) return null
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { amr?: Array<{ method?: string; timestamp?: number }> }
    const times = (Array.isArray(json.amr) ? json.amr : []).filter((m) => MFA_METHODS.has(m.method ?? '') && Number.isFinite(m.timestamp)).map((m) => m.timestamp! * 1000)
    return times.length ? Math.max(...times) : null
  } catch {
    return null
  }
}
