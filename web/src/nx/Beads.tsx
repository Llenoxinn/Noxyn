import type { KeyboardEvent, ReactNode } from 'react'

export interface BeadOption<V> {
  value: V
  label: ReactNode
  sub?: ReactNode
  mark?: ReactNode
}

interface BeadsProps<V> {
  options: BeadOption<V>[]
  value: V
  onChange: (value: V) => void
  /** The group's name for screen readers. */
  label: string
  /** The horizontal "progress" form: four answers in a row. */
  across?: boolean
}

/** The prototype's beads(): a radio group with one bead that slides to the answer you pick. */
export function Beads<V extends string | number>({ options, value, onChange, label, across }: BeadsProps<V>) {
  const found = options.findIndex((o) => o.value === value)
  const at = Math.max(0, found)

  function arrows(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    const next = (i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length
    onChange(options[next].value)
    e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role=radio]')[next].focus()
  }

  return (
    <div className={across ? 'beads across' : 'beads'} role="radiogroup" aria-label={label} style={{ ['--at' as string]: at }}>
      <s aria-hidden="true" />
      {options.map((o, i) => (
        <button key={o.value} type="button" role="radio" aria-checked={i === found} tabIndex={i === at ? 0 : -1} onClick={() => onChange(o.value)} onKeyDown={(e) => arrows(e, i)}>
          <i />
          {o.mark}
          <span>
            <b>{o.label}</b>
            {o.sub && <small>{o.sub}</small>}
          </span>
        </button>
      ))}
      <u className="bead" aria-hidden="true" />
    </div>
  )
}
