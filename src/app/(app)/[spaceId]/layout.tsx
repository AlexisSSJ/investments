import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { createServerClient } from '@/lib/supabase/server'
import { signOutAction } from '@/app/actions/auth'

export default async function SpaceLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ spaceId: string }>
}) {
  const { spaceId } = await params
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: membership } = await supabase
    .from('space_members')
    .select('role')
    .eq('space_id', spaceId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (!membership) redirect('/welcome')

  const { data: space } = await supabase
    .from('spaces')
    .select('name')
    .eq('id', spaceId)
    .single()
  if (!space) notFound()

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 px-6 py-10">
      <nav className="flex items-center justify-between">
        <Link href={`/${spaceId}`} className="font-display text-2xl tracking-tight">
          {space.name}
        </Link>
        <div className="flex items-center gap-3">
          {membership.role === 'owner' ? (
            <Link
              href={`/${spaceId}/invites`}
              className="rounded-3xl border border-coffee/10 px-4 py-2 font-sans text-sm text-coffee"
            >
              Invitar
            </Link>
          ) : null}
          <form action={signOutAction}>
            <button
              type="submit"
              className="rounded-3xl bg-coffee px-4 py-2 font-sans text-sm text-cream"
            >
              Salir
            </button>
          </form>
        </div>
      </nav>
      {children}
    </div>
  )
}
