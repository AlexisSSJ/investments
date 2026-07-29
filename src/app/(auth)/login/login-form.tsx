'use client'
import { useActionState } from 'react'
import { signInAction } from '@/app/actions/auth'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Input } from '@/ui/Input'

export function LoginForm() {
  const [state, formAction, pending] = useActionState(signInAction, undefined)
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field label="Correo" htmlFor="email" error={state?.error}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Contraseña" htmlFor="password" error={state?.error}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          minLength={6}
        />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? 'Entrando…' : 'Entrar'}
      </Button>
    </form>
  )
}
