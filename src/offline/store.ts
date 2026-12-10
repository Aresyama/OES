import { appMode } from '../config/appMode'
import { isExpired, validateSnapshot, type OfflineSnapshot } from './snapshot'

/**
 * Persistence for public offline snapshots: one record per conference slug,
 * written in a single transaction (a snapshot is replaced whole or not at
 * all). IndexedDB in browsers; an in-memory store in tests. Nothing else is
 * stored here.
 */
export interface OfflineStore {
  /** False when this browser offers no persistent storage for it. */
  available(): boolean
  get(slug: string): Promise<unknown>
  put(snapshot: OfflineSnapshot): Promise<void>
  delete(slug: string): Promise<void>
}

export class OfflineStorageUnavailableError extends Error {
  constructor() {
    super('Offline storage is not available in this browser')
    this.name = 'OfflineStorageUnavailableError'
  }
}

const DB_NAME = `conferenceapp:offline:${appMode}`
const STORE = 'snapshots'

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new OfflineStorageUnavailableError())
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new OfflineStorageUnavailableError())
    req.onblocked = () => reject(new OfflineStorageUnavailableError())
  })
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  try {
    const tx = db.transaction(STORE, mode)
    const result = request(run(tx.objectStore(STORE)))
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error ?? new Error('Offline storage transaction aborted'))
    })
    return await result
  } finally {
    db.close()
  }
}

export const indexedDbStore: OfflineStore = {
  available: () => typeof indexedDB !== 'undefined',
  get: (slug) => withStore('readonly', (s) => s.get(slug)),
  put: async (snapshot) => {
    await withStore('readwrite', (s) => s.put(snapshot, snapshot.slug))
  },
  delete: async (slug) => {
    await withStore('readwrite', (s) => s.delete(slug))
  },
}

export function createMemoryStore(): OfflineStore & { records: Map<string, unknown> } {
  const records = new Map<string, unknown>()
  return {
    records,
    available: () => true,
    get: async (slug) => (records.has(slug) ? structuredClone(records.get(slug)) : undefined),
    put: async (snapshot) => {
      records.set(snapshot.slug, structuredClone(snapshot))
    },
    delete: async (slug) => {
      records.delete(slug)
    },
  }
}

let activeStore: OfflineStore = indexedDbStore

export const offlineStore = (): OfflineStore => activeStore

/** Tests only. */
export function setOfflineStoreForTests(store: OfflineStore): void {
  activeStore = store
}

export type SavedSnapshot =
  | { status: 'usable'; snapshot: OfflineSnapshot }
  | { status: 'expired'; savedAt: string }
  | { status: 'none' }

/**
 * Reads the saved snapshot for a conference. Corrupt, incompatible or
 * mismatched records are removed and reported as none; expired ones are kept
 * (replaced by the next successful refresh) but never presented.
 */
export async function readSavedSnapshot(slug: string, now: Date, conferenceId?: string): Promise<SavedSnapshot> {
  let raw: unknown
  try {
    raw = await offlineStore().get(slug)
  } catch {
    return { status: 'none' }
  }
  if (raw === undefined || raw === null) return { status: 'none' }
  const snapshot = validateSnapshot(raw, { slug, mode: appMode, conferenceId })
  if (!snapshot) {
    await removeSavedSnapshot(slug)
    return { status: 'none' }
  }
  return isExpired(snapshot, now) ? { status: 'expired', savedAt: snapshot.savedAt } : { status: 'usable', snapshot }
}

export async function removeSavedSnapshot(slug: string): Promise<void> {
  try {
    await offlineStore().delete(slug)
  } catch {
    // Storage unavailable: nothing can be stored there either.
  }
}
