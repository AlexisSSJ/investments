import { createServerClient } from '@/lib/supabase/server'
import { BentoDashboard } from './_components/BentoDashboard'
import { RealtimeSync } from './_components/RealtimeSync'

export default async function SpaceDashboard({
  params,
}: {
  params: Promise<{ spaceId: string }>
}) {
  const { spaceId } = await params
  const supabase = await createServerClient()

  const [{ data: accounts }, { data: tx }] = await Promise.all([
    supabase
      .from('accounts')
      .select('id, name, balance, currency')
      .eq('space_id', spaceId)
      .order('created_at', { ascending: true }),
    supabase
      .from('transactions')
      .select('id, amount, category, is_private, created_at, account_id')
      .order('created_at', { ascending: false })
      .limit(10),
  ])

  return (
    <>
      <RealtimeSync
        spaceId={spaceId}
        accountIds={(accounts ?? []).map((a) => a.id)}
      />
      <BentoDashboard accounts={accounts ?? []} transactions={tx ?? []} />
    </>
  )
}
