import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { BackIcon } from './icons'

export type ButtonVariant = 'pri' | 'ink' | 'sec' | 'ghost' | 'onink' | 'inkline' | 'dang'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `pri` is the one filled button: use it at most once per view. */
  variant: ButtonVariant
  size?: 'sm'
  /** A second, smaller line: the prototype's two-line button. */
  sub?: ReactNode
  ref?: Ref<HTMLButtonElement>
}

/**
 * The prototype's button. Usage rule: one filled button (`pri`) per view; everything else is ink, sec or ghost.
 * Disabled is drawn in the faint colour by noxyn.css, never with opacity.
 */
export function Button({ variant, size, sub, className, children, ...rest }: ButtonProps) {
  const cls = ['btn', variant, size, sub != null && 'two', className].filter(Boolean).join(' ')
  return (
    <button type="button" className={cls} {...rest}>
      {sub == null ? (
        children
      ) : (
        <>
          <b>{children}</b>
          <small>{sub}</small>
        </>
      )}
    </button>
  )
}

/** Undo is always a button. */
export function UndoButton({ children = 'Undo', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="undo" {...rest}>
      <BackIcon />
      {children}
    </button>
  )
}
