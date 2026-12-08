import { useRef } from 'react'
import type { HTMLAttributes, KeyboardEvent, ReactNode } from 'react'

export function Badge({
  tone = 'neutral',
  children,
  className,
  ...rest
}: HTMLAttributes<HTMLSpanElement> & { tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' }) {
  return (
    <span className={['ui-badge', `ui-badge--${tone}`, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </span>
  )
}

export function Card({
  padded = true,
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { padded?: boolean }) {
  return (
    <div className={['ui-card', padded && 'ui-card--padded', className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="ui-empty">
      {icon && <div className="ui-empty__icon" aria-hidden="true">{icon}</div>}
      <h2 className="ui-empty__title">{title}</h2>
      {description && <p className="ui-empty__desc">{description}</p>}
      {action && <div className="ui-empty__action">{action}</div>}
    </div>
  )
}

export interface SegmentedOption<T extends string> {
  value: T
  label: ReactNode
}

/** Radio-group style switch. Arrow keys move the selection. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Accessible name for the group. */
  label: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  function onKeyDown(event: KeyboardEvent, index: number) {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (index + step + options.length) % options.length
    onChange(options[next].value)
    refs.current[next]?.focus()
  }

  return (
    <div className="ui-seg" role="radiogroup" aria-label={label}>
      {options.map((option, index) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[index] = el
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            className={['ui-seg__item', selected && 'is-selected'].filter(Boolean).join(' ')}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

/** Maps a course code ("CMSC 141") to its colour token. Unknown/no course gets a neutral grey. */
export function courseColor(code: string | null | undefined): string {
  if (!code) return 'var(--course-none)'
  return `var(--course-${code.toLowerCase().replace(/\s+/g, '')}, var(--course-none))`
}

/** Small coloured dot identifying a course. Decorative; pair it with the code as text. */
export function CourseDot({ code, size = 8 }: { code: string | null | undefined; size?: number }) {
  return <span className="ui-dot" style={{ background: courseColor(code), width: size, height: size }} aria-hidden="true" />
}
