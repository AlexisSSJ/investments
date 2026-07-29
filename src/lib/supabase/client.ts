'use client'
import { createBrowserClient as createSsrBrowser } from '@supabase/ssr'

let cached: ReturnType<typeof createSsrBrowser> | null = null

export function createBrowserClient() {
  if (cached) return cached
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  cached = createSsrBrowser(url, anonKey)
  return cached
}
