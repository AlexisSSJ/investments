import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { createSpaceAction } from '@/app/actions/spaces'
import { JoinForm } from '../join/join-form'
import { Button } from '@/ui/Button'
import { Input } from '@/ui/Input'
import { Field } from '@/ui/Field'

export const dynamic = 'force-dynamic'

async function handleCreateSpace(formData: FormData) {
  'use server'
  await createSpaceAction(formData)
}

export default async function WelcomePage() {
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: membership } = await supabase
    .from('space_members')
    .select('space_id')
    .eq('user_id', user.id)
    .maybeSingle()

  if (membership) redirect(`/${membership.space_id}`)

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center gap-12 px-6 py-12">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-coffee-muted">
          Espresso
        </p>
        <h1 className="font-display text-4xl tracking-tight">
          Hola. ¿Cómo quieres empezar?
        </h1>
      </header>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <form action={handleCreateSpace} className="flex flex-col gap-4 rounded-3xl bg-coffee p-6 text-cream">
          <h2 className="font-display text-2xl">Crear un espacio</h2>
          <Field label="Nombre del espacio" htmlFor="space-name">
            <Input
              id="space-name"
              name="name"
              defaultValue="Nuestro Hogar"
              required
              minLength={2}
              maxLength={60}
              className="text-coffee"
            />
          </Field>
          <Button type="submit" variant="secondary">
            Crear
          </Button>
        </form>

        <div className="flex flex-col gap-4 rounded-3xl bg-sage p-6 text-coffee">
          <h2 className="font-display text-2xl">Unirme con un código</h2>
          <p className="text-sm opacity-90">
            Pega el código de 6 caracteres que te dio tu pareja.
          </p>
          <JoinForm />
        </div>
      </section>
    </main>
  )
}
