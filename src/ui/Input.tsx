import { forwardRef, type InputHTMLAttributes } from 'react'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = '', ...rest }, ref) {
    return (
      <input
        ref={ref}
        className={`w-full rounded-3xl border border-coffee/10 bg-cream-soft px-5 py-3 font-sans text-coffee placeholder:text-coffee-muted focus:border-coffee focus:outline-none focus:ring-2 focus:ring-coffee/20 ${className}`}
        {...rest}
      />
    )
  }
)
