'use server'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { generateInviteCode } from '@/lib/invites/generate'
import { ensureDefaultAccount } from '@/app/actions/spaces'

export async function redeemInviteAction(
  _prev: { error: string } | undefined,
  formData: FormData
) {
  const raw = String(formData.get('code') ?? '').trim().toLowerCase()
  if (!/^[abcdefghijkmnpqrstuvwxyz23456789]{6}$/.test(raw)) {
    return { error: 'El código debe tener 6 caracteres.' }
  }

  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Tu sesión expiró. Vuelve a entrar.' }

  const { data: spaceId, error } = await supabase.rpc('redeem_invite', {
    p_code: raw,
  })

  if (error) {
    if (/cannot redeem your own invite/i.test(error.message)) {
      return { error: 'No puedes usar tu propio código.' }
    }
    return { error: 'Este código expiró o ya fue usado.' }
  }
  if (!spaceId) return { error: 'Algo salió mal al unirte.' }

  await ensureDefaultAccount(spaceId, user.id)
  redirect(`/${spaceId}`)
}

export async function createInviteAction(spaceId: string) {
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'no session' }

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()

  for (let attempt = 0; attempt < 3; attempt++) {
    const code = generateInviteCode()
    const { data, error } = await supabase
      .from('invites')
      .insert({ space_id: spaceId, code, created_by: user.id, expires_at: expiresAt })
      .select('code, expires_at')
      .single()

    if (!error && data) {
      return { ok: true, code: data.code, expiresAt: data.expires_at }
    }
    if (error && !/duplicate key|unique/i.test(error.message)) {
      return { error: error.message }
    }
    // collision; retry
  }
  return { error: 'No se pudo generar un código. Intenta de nuevo.' }
}

export async function revokeInviteAction(inviteId: string) {
  const supabase = await createServerClient()
  const { error } = await supabase
    .from('invites')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', inviteId)
  if (error) return { error: error.message }
  return { ok: true }
}
