/**
 * Offline snapshot policy (docs/OFFLINE.md). Project defaults, configurable
 * here; they limit what is shown, they do not guarantee that saved
 * information is current.
 */
export const OFFLINE_SNAPSHOT_FORMAT = 1
/** A saved snapshot older than this is not presented until an online refresh succeeds. */
export const OFFLINE_MAX_AGE_DAYS = 7
export const OFFLINE_MAX_AGE_MS = OFFLINE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000
/** Upper bound for one conference's saved public information (serialized). */
export const OFFLINE_MAX_BYTES = 2_000_000
/** While online, a saved snapshot is refreshed after a successful load once it is this old. */
export const OFFLINE_REFRESH_AFTER_MS = 10 * 60 * 1000
