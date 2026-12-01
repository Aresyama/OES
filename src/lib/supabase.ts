import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { appConfig } from '../config/appConfig'
import type { Database } from '../types/database.generated'

export type TypedSupabaseClient = SupabaseClient<Database>

let client: TypedSupabaseClient | null = null

export function isSupabaseConfigured(config = appConfig.supabase): boolean {
  return Boolean(config.url && config.publishableKey)
}

/**
 * Returns the shared Supabase client, or null when public configuration is
 * absent so the app can run as a prototype without credentials.
 */
export function getSupabaseClient(): TypedSupabaseClient | null {
  if (client) return client
  const { url, publishableKey } = appConfig.supabase
  if (!url || !publishableKey) return null
  client = createClient<Database>(url, publishableKey)
  return client
}
