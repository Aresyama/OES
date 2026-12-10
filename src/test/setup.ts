import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'
import { resetStoreCache } from '../state/localStore'

beforeEach(async () => {
  // jsdom has no IndexedDB: offline snapshots use a fresh in-memory store per test.
  // Imported here, after each test file's module mocks (such as the app mode) apply.
  const { createMemoryStore, setOfflineStoreForTests } = await import('../offline/store')
  setOfflineStoreForTests(createMemoryStore())
})

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  resetStoreCache()
})
