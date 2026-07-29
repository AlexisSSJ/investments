'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'

export function RealtimeSync({
  spaceId,
  accountIds,
}: {
  spaceId: string
  accountIds: string[]
}) {
  const router = useRouter()

  useEffect(() => {
    if (accountIds.length === 0) return
    const supabase = createBrowserClient()
    const channel = supabase
      .channel(`space:${spaceId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transactions' },
        () => router.refresh()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'accounts',
          filter: `space_id=eq.${spaceId}`,
        },
        () => router.refresh()
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [spaceId, accountIds, router])

  return null
}
