import { forwardRef, type ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost'
const variants: Record<Variant, string> = {
  primary: 'bg-coffee text-cream hover:bg-coffee-soft',
  secondary: 'bg-sage text-coffee hover:bg-sage-deep hover:text-cream',
  ghost: 'bg-transparent text-coffee hover:bg-cream-deep',
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button({ variant = 'primary', className = '', ...rest }, ref) {
    return (
      <button
        ref={ref}
        className={`rounded-3xl px-5 py-3 font-sans text-sm font-medium transition-colors disabled:opacity-50 ${variants[variant]} ${className}`}
        {...rest}
      />
    )
  }
)
