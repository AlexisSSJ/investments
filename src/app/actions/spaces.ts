'use server'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

export async function createSpaceAction(formData: FormData) {
  const name = String(formData.get('name') ?? '').trim() || 'Nuestro Hogar'
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'no session' }

  const { data: space, error } = await supabase
    .from('spaces')
    .insert({ name, is_shared: true, owner_id: user.id })
    .select('id')
    .single()

  if (error || !space) {
    return { error: error?.message ?? 'no se pudo crear el espacio' }
  }

  await supabase
    .from('space_members')
    .insert({ space_id: space.id, user_id: user.id, role: 'owner' })

  await supabase
    .from('accounts')
    .insert({ space_id: space.id, name: 'Efectivo', balance: 0, currency: 'MXN' })

  redirect(`/${space.id}`)
}

export async function ensureDefaultAccount(spaceId: string, _userId: string) {
  const supabase = await createServerClient()
  // Idempotent: only create if no account with this name+space exists.
  const { data: existing } = await supabase
    .from('accounts')
    .select('id')
    .eq('space_id', spaceId)
    .eq('name', 'Efectivo')
    .maybeSingle()
  if (existing) return existing.id
  const { data, error } = await supabase
    .from('accounts')
    .insert({ space_id: spaceId, name: 'Efectivo', balance: 0, currency: 'MXN' })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}
