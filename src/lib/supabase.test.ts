import { describe, expect, it, vi } from 'vitest'
import { getSupabaseClient, isSupabaseConfigured } from './supabase'

vi.mock('../config/appConfig', () => ({
  appConfig: { productName: 'Test', supabase: { url: null, publishableKey: null } },
}))

describe('optional Supabase configuration', () => {
  it('reports unconfigured when values are missing', () => {
    expect(isSupabaseConfigured({ url: null, publishableKey: null })).toBe(false)
    expect(isSupabaseConfigured({ url: 'https://example.supabase.co', publishableKey: null })).toBe(
      false,
    )
  })

  it('reports configured when both public values are present', () => {
    expect(
      isSupabaseConfigured({ url: 'https://example.supabase.co', publishableKey: 'public-key' }),
    ).toBe(true)
  })

  it('returns no client when credentials are absent', () => {
    expect(getSupabaseClient()).toBeNull()
  })
})
