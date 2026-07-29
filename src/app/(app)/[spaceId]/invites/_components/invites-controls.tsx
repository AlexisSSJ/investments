'use client'
import { useState, useTransition } from 'react'
import { createInviteAction, revokeInviteAction } from '@/app/actions/invites'
import { Button } from '@/ui/Button'

type Invite = {
  id: string
  code: string
  expiresAt: string
  redeemedAt: string | null
  revokedAt: string | null
  createdAt: string
}

function status(i: Invite): 'active' | 'redeemed' | 'revoked' | 'expired' {
  if (i.redeemedAt) return 'redeemed'
  if (i.revokedAt) return 'revoked'
  if (new Date(i.expiresAt) < new Date()) return 'expired'
  return 'active'
}

const statusColor: Record<ReturnType<typeof status>, string> = {
  active: 'bg-sage text-coffee',
  redeemed: 'bg-coffee text-cream',
  revoked: 'bg-rose text-cream',
  expired: 'bg-coffee-muted text-cream',
}

export function InvitesControls({
  spaceId,
  invites,
}: {
  spaceId: string
  invites: Invite[]
}) {
  const [pending, start] = useTransition()
  const [active, setActive] = useState<Invite | null>(
    invites.find((i) => status(i) === 'active') ?? null
  )
  const [error, setError] = useState<string | null>(null)

  const generate = () => {
    setError(null)
    start(async () => {
      const res = await createInviteAction(spaceId)
      if ('error' in res && res.error) setError(res.error)
      else if ('code' in res && res.code) {
        setActive({
          id: 'new',
          code: res.code,
          expiresAt: res.expiresAt ?? new Date(Date.now() + 7 * 86_400_000).toISOString(),
          redeemedAt: null,
          revokedAt: null,
          createdAt: new Date().toISOString(),
        })
        // Trigger a soft refresh by reloading the route.
        window.location.reload()
      }
    })
  }

  const revoke = (id: string) => {
    start(async () => {
      await revokeInviteAction(id)
      window.location.reload()
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-3xl bg-cream-deep p-6">
        <Button onClick={generate} disabled={pending}>
          {pending ? 'Generando…' : 'Generar código'}
        </Button>
        {error ? <p className="text-sm text-rose">{error}</p> : null}
        {active ? (
          <div className="flex flex-col gap-2">
            <p className="font-mono text-xs uppercase tracking-widest text-coffee-muted">
              Código activo
            </p>
            <p className="font-mono text-4xl tracking-[0.4em]">{active.code}</p>
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(active.code)}
              className="self-start rounded-3xl border border-coffee/10 px-4 py-2 font-sans text-sm text-coffee"
            >
              Copiar
            </button>
          </div>
        ) : null}
      </div>

      <ul className="flex flex-col gap-2">
        {invites.map((i) => {
          const s = status(i)
          return (
            <li
              key={i.id}
              className="flex items-center justify-between rounded-3xl bg-cream-soft p-4"
            >
              <span className="font-mono tracking-widest">{i.code}</span>
              <span className={`rounded-3xl px-3 py-1 text-xs ${statusColor[s]}`}>{s}</span>
              {s === 'active' ? (
                <Button variant="ghost" onClick={() => revoke(i.id)}>
                  Revocar
                </Button>
              ) : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
