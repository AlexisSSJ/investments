import Link from 'next/link'
import { SignupForm } from './signup-form'

export default function SignupPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-8 px-6 py-12">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-coffee-muted">
          Espresso
        </p>
        <h1 className="font-display text-4xl tracking-tight">Crea tu cuenta</h1>
        <p className="text-sm text-coffee-soft">
          Te enviamos un correo de confirmación. Después podrás crear o unirte a tu espacio compartido.
        </p>
      </header>
      <SignupForm />
      <p className="text-center font-sans text-sm text-coffee-soft">
        ¿Ya tienes cuenta?{' '}
        <Link href="/login" className="font-medium text-coffee underline">
          Entra
        </Link>
      </p>
    </main>
  )
}
