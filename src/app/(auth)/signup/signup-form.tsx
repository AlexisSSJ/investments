'use client'
import { useActionState } from 'react'
import { signUpAction } from '@/app/actions/auth'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Input } from '@/ui/Input'

export function SignupForm() {
  const [state, formAction, pending] = useActionState(signUpAction, undefined)
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field label="Cómo te llamas" htmlFor="display_name" error={state?.error}>
        <Input id="display_name" name="display_name" required minLength={2} maxLength={60} />
      </Field>
      <Field label="Correo" htmlFor="email" error={state?.error}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Contraseña" htmlFor="password" error={state?.error}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
        />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? 'Creando…' : 'Crear cuenta'}
      </Button>
    </form>
  )
}
