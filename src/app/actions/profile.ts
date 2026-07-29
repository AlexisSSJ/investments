'use server'
import { createServerClient } from '@/lib/supabase/server'

export async function upsertDisplayName(displayName: string) {
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'no session' }
  const { error } = await supabase
    .from('profiles')
    .upsert({ id: user.id, display_name: displayName })
  if (error) return { error: error.message }
  return { ok: true }
}
