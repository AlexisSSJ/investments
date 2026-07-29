import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (user) redirect('/welcome')

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center gap-10 px-6 py-12">
      <header className="flex flex-col gap-4">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-coffee-muted">
          Espresso · finanzas con calma
        </p>
        <h1 className="font-display text-5xl leading-[1.05] tracking-tight md:text-6xl">
          Lleva el control de tu dinero
          <br />
          <span className="italic text-sage-deep">sin perder el calor.</span>
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-coffee-soft">
          Un registro de gastos para parejas. Fondo crema, acentos salvia. Realtime para que ambos vean el mismo café.
        </p>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href="/signup"
          className="rounded-3xl bg-coffee px-6 py-3 font-sans text-sm font-medium text-cream"
        >
          Crear cuenta
        </Link>
        <Link
          href="/login"
          className="rounded-3xl border border-coffee/10 px-6 py-3 font-sans text-sm font-medium text-coffee"
        >
          Ya tengo cuenta
        </Link>
      </div>
    </main>
  )
}
