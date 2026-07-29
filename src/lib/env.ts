let cached: ReturnType<typeof readEnv> | null = null

function readEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url) throw new Error('Missing env var: NEXT_PUBLIC_SUPABASE_URL')
  if (!anonKey) throw new Error('Missing env var: NEXT_PUBLIC_SUPABASE_ANON_KEY')
  if (!serviceRoleKey) {
    throw new Error('Missing env var: SUPABASE_SERVICE_ROLE_KEY')
  }

  return { url, anonKey, serviceRoleKey }
}

export function getEnv() {
  if (cached) return cached
  cached = readEnv()
  return cached
}

export type Env = ReturnType<typeof getEnv>

export function __resetForTesting() {
  cached = null
}
