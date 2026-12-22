import type { ReactNode } from 'react'
import { TickIcon } from './icons'

interface ToggleProps {
  label: string
  sub?: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}

/** The prototype's toggle(): a whole row, with the tick living in the switch's handle. */
export function Toggle({ label, sub, checked, onChange, disabled }: ToggleProps) {
  return (
    <label className="set">
      <span>
        <b>{label}</b>
        {sub && <small>{sub}</small>}
      </span>
      <button type="button" role="switch" aria-checked={checked} className="tog" aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}>
        <i>
          <TickIcon />
          <u />
        </i>
      </button>
    </label>
  )
}
