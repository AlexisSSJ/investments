'use client'
import { useActionState } from 'react'
import { redeemInviteAction } from '@/app/actions/invites'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Input } from '@/ui/Input'

export function JoinForm() {
  const [state, formAction, pending] = useActionState(redeemInviteAction, undefined)
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Field label="Código" htmlFor="code" error={state?.error}>
        <Input
          id="code"
          name="code"
          inputMode="text"
          autoCapitalize="characters"
          required
          minLength={6}
          maxLength={6}
          pattern="[abcdefghijkmnpqrstuvwxyz23456789]{6}"
          className="font-mono text-lg tracking-[0.4em] text-coffee"
        />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? 'Uniéndome…' : 'Unirme'}
      </Button>
    </form>
  )
}
