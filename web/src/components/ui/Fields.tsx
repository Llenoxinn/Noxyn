import { useId } from 'react'
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

interface FieldProps {
  /** Visible label. Required for accessibility. */
  label: string
  hint?: string
  /** Error message; marks the control invalid and is announced. */
  error?: string | null
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: FieldProps & { id: string; children: (describedBy: string | undefined) => ReactNode }) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined
  return (
    <div className="ui-field">
      <label className="ui-field__label" htmlFor={id}>{label}</label>
      {children(describedBy)}
      {hint && <p className="ui-field__hint" id={hintId}>{hint}</p>}
      {error && <p className="ui-field__error" id={errorId} role="alert">{error}</p>}
    </div>
  )
}

export type InputProps = FieldProps & InputHTMLAttributes<HTMLInputElement>

export function Input({ label, hint, error, id, className, ...rest }: InputProps) {
  const auto = useId()
  const fieldId = id ?? auto
  return (
    <Field id={fieldId} label={label} hint={hint} error={error}>
      {(describedBy) => (
        <input
          id={fieldId}
          className={['ui-control', className].filter(Boolean).join(' ')}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...rest}
        />
      )}
    </Field>
  )
}

export type TextareaProps = FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>

export function Textarea({ label, hint, error, id, className, rows = 4, ...rest }: TextareaProps) {
  const auto = useId()
  const fieldId = id ?? auto
  return (
    <Field id={fieldId} label={label} hint={hint} error={error}>
      {(describedBy) => (
        <textarea
          id={fieldId}
          rows={rows}
          className={['ui-control', 'ui-control--area', className].filter(Boolean).join(' ')}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...rest}
        />
      )}
    </Field>
  )
}

export type SelectProps = FieldProps & SelectHTMLAttributes<HTMLSelectElement>

/** Native select, styled. Pass <option> children. */
export function Select({ label, hint, error, id, className, children, ...rest }: SelectProps) {
  const auto = useId()
  const fieldId = id ?? auto
  return (
    <Field id={fieldId} label={label} hint={hint} error={error}>
      {(describedBy) => (
        <select
          id={fieldId}
          className={['ui-control', 'ui-control--select', className].filter(Boolean).join(' ')}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...rest}
        >
          {children}
        </select>
      )}
    </Field>
  )
}

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /** Visible label. Omit only if you pass aria-label. */
  label?: string
}

/** Checkbox with an animated tick. */
export function Checkbox({ label, className, ...rest }: CheckboxProps) {
  return (
    <label className={['ui-check', className].filter(Boolean).join(' ')}>
      <input type="checkbox" className="ui-check__input" {...rest} />
      <span className="ui-check__box" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none">
          <path className="ui-check__tick" d="M3.5 8.5l3 3 6-7" pathLength="1" />
        </svg>
      </span>
      {label && <span className="ui-check__label">{label}</span>}
    </label>
  )
}
