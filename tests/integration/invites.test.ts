import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { getTestClient, signInAs } from './supabase-test-client'

const ALICE = `alice-${Date.now()}@espresso.local`
const BOB = `bob-${Date.now()}@espresso.local`
const PASSWORD = 'test-password-123'

const admin = getTestClient()

async function createUser(email: string) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  })
  if (error) throw error
  return data.user!
}

describe('invite flow', () => {
  let aliceId = ''
  let bobId = ''
  let spaceId = ''

  beforeAll(async () => {
    const alice = await createUser(ALICE)
    const bob = await createUser(BOB)
    aliceId = alice.id
    bobId = bob.id

    const { data: space } = await admin
      .from('spaces')
      .insert({ name: 'Hogar Test', is_shared: true, owner_id: aliceId })
      .select('id')
      .single()
    spaceId = space!.id

    await admin.from('space_members').insert({
      space_id: spaceId,
      user_id: aliceId,
      role: 'owner',
    })
  })

  afterAll(async () => {
    await admin.from('space_members').delete().eq('space_id', spaceId)
    await admin.from('invites').delete().eq('space_id', spaceId)
    await admin.from('accounts').delete().eq('space_id', spaceId)
    await admin.from('spaces').delete().eq('id', spaceId)
    await admin.auth.admin.deleteUser(aliceId)
    await admin.auth.admin.deleteUser(bobId)
  })

  it('owner can create an invite and partner can redeem it', async () => {
    // Create the invite via service_role (bypasses RLS for setup).
    const { error: createErr } = await admin.from('invites').insert({
      space_id: spaceId,
      code: 'testcode',
      created_by: aliceId,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    })
    expect(createErr).toBeNull()

    // Sign in as Bob (the redeemer) on a separate anon client.
    const bob = await signInAs(BOB, PASSWORD)
    const { data: redeemedSpace, error: redeemErr } = await bob.rpc('redeem_invite', {
      p_code: 'testcode',
    })
    expect(redeemErr).toBeNull()
    expect(redeemedSpace).toBe(spaceId)

    // Verify Bob is now a member (via service_role to bypass RLS).
    const { data: member } = await admin
      .from('space_members')
      .select('role')
      .eq('space_id', spaceId)
      .eq('user_id', bobId)
      .single()
    expect(member?.role).toBe('member')

    // Redeeming again fails.
    const { error: dupErr } = await bob.rpc('redeem_invite', { p_code: 'testcode' })
    expect(dupErr).not.toBeNull()
  })

  it('expired invite is rejected', async () => {
    await admin.from('invites').insert({
      space_id: spaceId,
      code: 'expired',
      created_by: aliceId,
      expires_at: new Date(Date.now() - 1000).toISOString(),
    })
    const bob = await signInAs(BOB, PASSWORD)
    const { error } = await bob.rpc('redeem_invite', { p_code: 'expired' })
    expect(error).not.toBeNull()
  })

  it('self-redeem is rejected', async () => {
    await admin.from('invites').insert({
      space_id: spaceId,
      code: 'selfone',
      created_by: aliceId,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    })
    const alice = await signInAs(ALICE, PASSWORD)
    const { error } = await alice.rpc('redeem_invite', { p_code: 'selfone' })
    expect(error?.message).toMatch(/cannot redeem your own invite/i)
  })
})
