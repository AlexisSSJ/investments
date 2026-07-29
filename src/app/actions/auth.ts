'use server'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { mapAuthError } from '@/lib/auth/errors'

export type ActionResult = { error: string } | undefined

export async function signUpAction(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const displayName = String(formData.get('display_name') ?? '').trim()

  if (!email || !password || !displayName) {
    return { error: 'Todos los campos son obligatorios.' }
  }

  const supabase = await createServerClient()
  const { data, error } = await supabase.auth.signUp({ email, password })

  if (error) {
    return { error: mapAuthError(error).message }
  }

  // Best-effort profile insert; ignore unique violations (the row may
  // already exist if the user re-tried signup). The retry on the next
  // request will pick it up.
  if (data.user) {
    await supabase
      .from('profiles')
      .upsert({ id: data.user.id, display_name: displayName })
  }

  redirect('/welcome')
}

export async function signInAction(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  if (!email || !password) {
    return { error: 'Todos los campos son obligatorios.' }
  }

  const supabase = await createServerClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    return { error: mapAuthError(error).message }
  }

  redirect('/')
}

export async function signOutAction() {
  const supabase = await createServerClient()
  await supabase.auth.signOut()
  redirect('/login')
}

export async function resendConfirmationAction(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim()
  if (!email) return { error: 'Ingresa tu correo.' }
  const supabase = await createServerClient()
  const { error } = await supabase.auth.resend({ type: 'signup', email })
  if (error) return { error: 'No pudimos reenviar el correo. Intenta más tarde.' }
  return { ok: true }
}
