import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { getEnv, __resetForTesting } from './env'

describe('getEnv', () => {
  const original = { ...process.env }
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    __resetForTesting()
  })
  afterEach(() => {
    process.env = { ...original }
  })

  it('returns the parsed env when all vars are set', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test'

    const env = getEnv()

    expect(env.url).toBe('http://localhost:54321')
    expect(env.anonKey).toBe('anon-test')
    expect(env.serviceRoleKey).toBe('service-test')
  })

  it('throws when NEXT_PUBLIC_SUPABASE_URL is missing', () => {
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
    expect(() => getEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/)
  })

  it('throws when NEXT_PUBLIC_SUPABASE_ANON_KEY is missing', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
    expect(() => getEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/)
  })
})
