import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { resetStoreCache } from '../state/localStore'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  resetStoreCache()
})
