import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { InvitesControls } from './_components/invites-controls'

export default async function InvitesPage({
  params,
}: {
  params: Promise<{ spaceId: string }>
}) {
  const { spaceId } = await params
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: space } = await supabase
    .from('spaces')
    .select('owner_id, name')
    .eq('id', spaceId)
    .single()
  if (!space) redirect('/welcome')
  if (space.owner_id !== user.id) redirect(`/${spaceId}`)

  const { data: invites } = await supabase
    .from('invites')
    .select('id, code, expires_at, redeemed_at, revoked_at, created_at')
    .eq('space_id', spaceId)
    .order('created_at', { ascending: false })

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 py-10">
      <header>
        <h1 className="font-display text-3xl tracking-tight">Invita a tu pareja</h1>
        <p className="mt-2 text-sm text-coffee-soft">
          Genera un código de 6 caracteres. Tu pareja lo pega en su pantalla de bienvenida y queda vinculada a {space.name}.
        </p>
      </header>
      <InvitesControls
        spaceId={spaceId}
        invites={(invites ?? []).map((i) => ({
          id: i.id,
          code: i.code,
          expiresAt: i.expires_at,
          redeemedAt: i.redeemed_at,
          revokedAt: i.revoked_at,
          createdAt: i.created_at,
        }))}
      />
    </main>
  )
}
