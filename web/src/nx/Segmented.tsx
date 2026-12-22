/** The prototype's small controls: the segmented control, the square tick box and the key cap (plain <kbd>). */
import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface SegmentedProps<V> {
  options: { value: V; label: ReactNode }[]
  value: V
  onChange: (value: V) => void
  label: string
  wrap?: boolean
}

export function Segmented<V extends string>({ options, value, onChange, label, wrap }: SegmentedProps<V>) {
  return (
    <div className={wrap ? 'seg wrap' : 'seg'} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** A square box that is ticked or empty. Name it with aria-label: the tick is drawn by CSS. */
export function Checkbox({ checked, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { checked: boolean; 'aria-label': string }) {
  return <button type="button" className={checked ? 'box on' : 'box'} aria-pressed={checked} {...rest} />
}
