import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  pressed: boolean
  /** A course token ("cmsc141") fills the pressed chip with its colour; otherwise ink. */
  course?: string
  mark?: ReactNode
  count?: ReactNode
}

/** The prototype's chip(): an index tab, not a pill. */
export function Chip({ pressed, course = 'text', mark, count, children, ...rest }: ChipProps) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} style={{ ['--c' as string]: `var(--${course})`, ['--onc' as string]: `var(--on-${course})` }} {...rest}>
      {mark && <i>{mark}</i>}
      <span>{children}</span>
      {count != null && <em>{count}</em>}
    </button>
  )
}
