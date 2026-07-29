import Link from 'next/link'
import { LoginForm } from './login-form'
import { resendConfirmationAction } from '@/app/actions/auth'

async function handleResend(formData: FormData) {
  'use server'
  await resendConfirmationAction(formData)
}

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-8 px-6 py-12">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-coffee-muted">
          Espresso
        </p>
        <h1 className="font-display text-4xl tracking-tight">Bienvenido de vuelta</h1>
      </header>
      <LoginForm />
      <p className="text-center font-sans text-sm text-coffee-soft">
        ¿Aún no tienes cuenta?{' '}
        <Link href="/signup" className="font-medium text-coffee underline">
          Crea una
        </Link>
      </p>
      <details className="rounded-3xl bg-cream-deep p-4 text-sm text-coffee-soft">
        <summary className="cursor-pointer font-mono text-xs uppercase tracking-widest">
          ¿No te llegó el correo de confirmación?
        </summary>
        <form action={handleResend} className="mt-3 flex gap-2">
          <input
            name="email"
            type="email"
            required
            placeholder="tu@correo.com"
            className="flex-1 rounded-3xl border border-coffee/10 bg-cream-soft px-4 py-2 font-sans text-coffee"
          />
          <button
            type="submit"
            className="rounded-3xl bg-coffee px-4 py-2 font-sans text-sm text-cream"
          >
            Reenviar
          </button>
        </form>
      </details>
    </main>
  )
}
