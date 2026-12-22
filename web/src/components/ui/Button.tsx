import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { Spinner } from './Spinner'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Leading icon (a lucide icon element). Decorative: the text label is the name. */
  icon?: ReactNode
  /** Shows a spinner and disables the button. */
  loading?: boolean
  /** React 19 passes ref as a plain prop; it reaches the <button> through ...rest, e.g. to move focus. */
  ref?: Ref<HTMLButtonElement>
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  loading = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={['ui-btn', `ui-btn--${variant}`, `ui-btn--${size}`, className].filter(Boolean).join(' ')}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size={14} /> : icon ? <span className="ui-btn__icon" aria-hidden="true">{icon}</span> : null}
      {children}
    </button>
  )
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  /** Required accessible name, also shown as the tooltip. */
  label: string
  icon: ReactNode
  variant?: 'ghost' | 'secondary' | 'danger'
  size?: ButtonSize
}

export function IconButton({
  label,
  icon,
  variant = 'ghost',
  size = 'md',
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={['ui-btn', 'ui-iconbtn', `ui-btn--${variant}`, `ui-btn--${size}`, className].filter(Boolean).join(' ')}
      {...rest}
    >
      <span aria-hidden="true" className="ui-btn__icon">{icon}</span>
    </button>
  )
}
