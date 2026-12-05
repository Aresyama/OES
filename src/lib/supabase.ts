import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { appConfig } from '../config/appConfig'
import type { Database } from '../types/database.generated'

export type TypedSupabaseClient = SupabaseClient<Database>

let client: TypedSupabaseClient | null = null

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  } catch {
    return false
  }
}

/** True when the public Supabase URL and publishable key are present and well formed. */
export function isSupabaseConfigured(config = appConfig.supabase): boolean {
  return Boolean(config.url && config.publishableKey && isValidUrl(config.url))
}

/**
 * Returns the shared Supabase client, or null when public configuration is
 * absent or invalid. Sessions use Supabase's own persistence and refresh;
 * sign-in is by six-digit code, so tokens are never read from the URL.
 */
export function getSupabaseClient(): TypedSupabaseClient | null {
  if (client) return client
  const { url, publishableKey } = appConfig.supabase
  if (!url || !publishableKey || !isSupabaseConfigured()) return null
  client = createClient<Database>(url, publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  })
  return client
}
