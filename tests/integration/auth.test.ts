import { describe, it, expect, afterAll } from 'vitest'
import { getTestClient } from './supabase-test-client'

const TEST_EMAIL = `test-${Date.now()}@espresso.local`
const TEST_PASSWORD = 'test-password-123'

describe('auth flow', () => {
  const admin = getTestClient()
  let createdUserId: string | null = null

  afterAll(async () => {
    // Best-effort cleanup; ignore if user is already gone.
    if (!createdUserId) return
    try {
      await admin.auth.admin.deleteUser(createdUserId)
    } catch {
      // user already deleted; nothing to do
    }
  })

  it('signs up a new user via the admin API', async () => {
    const { data, error } = await admin.auth.admin.createUser({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      email_confirm: true,
    })
    expect(error).toBeNull()
    expect(data.user?.email).toBe(TEST_EMAIL)
    createdUserId = data.user?.id ?? null
  })

  it('signs in the new user and returns a session', async () => {
    const { data, error } = await admin.auth.signInWithPassword({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    })
    expect(error).toBeNull()
    expect(data.session?.access_token).toBeTruthy()
  })
})
