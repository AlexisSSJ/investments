import type { ReactNode } from 'react'

export function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={htmlFor} className="font-mono text-xs uppercase tracking-widest text-coffee-muted">
        {label}
      </label>
      {children}
      {error ? <p className="font-sans text-sm text-rose">{error}</p> : null}
    </div>
  )
}
