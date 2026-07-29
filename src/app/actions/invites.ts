'use server'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

export async function redeemInviteAction(
  _prev: { error: string } | undefined,
  formData: FormData
) {
  const code = String(formData.get('code') ?? '').trim().toLowerCase()
  if (!code) return { error: 'Ingresa un código.' }

  const supabase = await createServerClient()
  const { data, error } = await supabase.rpc('redeem_invite', { p_code: code })
  if (error) return { error: 'Este código expiró o ya no es válido.' }
  redirect(`/${data}`)
}
