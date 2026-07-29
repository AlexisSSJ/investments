type Account = { id: string; name: string; balance: number; currency: string }
type Transaction = {
  id: string
  amount: number
  category: string
  is_private: boolean
  created_at: string
  account_id: string
}

const fmt = (amount: number, currency: string) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency }).format(amount)

export function BentoDashboard({
  accounts,
  transactions,
}: {
  accounts: Account[]
  transactions: Transaction[]
}) {
  const total = accounts.reduce((sum, a) => sum + Number(a.balance), 0)
  const currency = accounts[0]?.currency ?? 'MXN'

  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <article className="rounded-3xl bg-coffee p-6 text-cream md:col-span-2">
        <p className="font-mono text-xs uppercase tracking-[0.3em] opacity-80">Balance total</p>
        <p className="mt-2 font-display text-5xl tracking-tight">{fmt(total, currency)}</p>
        <p className="mt-3 text-sm opacity-90">
          {accounts.length === 0
            ? 'Aún no tienes cuentas. Crea una para empezar.'
            : `${accounts.length} cuenta${accounts.length === 1 ? '' : 's'}`}
        </p>
      </article>

      <article className="rounded-3xl bg-sage p-6 text-coffee">
        <p className="font-mono text-xs uppercase tracking-[0.3em] opacity-80">Movimientos</p>
        <p className="mt-2 font-display text-4xl tracking-tight">{transactions.length}</p>
        <p className="mt-3 text-sm opacity-90">Últimos 10</p>
      </article>

      <article className="rounded-3xl bg-cream-deep p-6 text-coffee md:col-span-3">
        <h2 className="font-display text-2xl">Cuentas</h2>
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {accounts.map((a) => (
            <li
              key={a.id}
              className="flex items-center justify-between rounded-3xl bg-cream-soft p-4"
            >
              <span className="font-sans">{a.name}</span>
              <span className="font-mono text-sm">{fmt(Number(a.balance), a.currency)}</span>
            </li>
          ))}
        </ul>
      </article>

      <article className="rounded-3xl bg-amber/30 p-6 text-coffee md:col-span-3">
        <h2 className="font-display text-2xl">Movimientos recientes</h2>
        <ul className="mt-4 flex flex-col gap-2">
          {transactions.length === 0 ? (
            <li className="font-sans text-sm text-coffee-soft">Sin movimientos aún.</li>
          ) : (
            transactions.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between rounded-3xl bg-cream-soft p-4"
              >
                <span className="font-sans">
                  {t.category}
                  {t.is_private ? ' · privado' : ''}
                </span>
                <span className="font-mono text-sm">
                  {fmt(Number(t.amount), currency)}
                </span>
              </li>
            ))
          )}
        </ul>
      </article>
    </section>
  )
}
