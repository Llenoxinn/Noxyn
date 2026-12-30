import { useId, useState } from 'react'
import type { InputHTMLAttributes, ReactNode, Ref } from 'react'
import { TickIcon, ZigLine } from './icons'

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label: string
  hint?: ReactNode
  /** Short text inside the box, before the input ("ROWS ="). */
  prefix?: ReactNode
  /** `bad` draws the zigzag, `ok` the tick. */
  status?: 'focus' | 'ok' | 'bad' | 'off'
  message?: ReactNode
  /** Limits the text and shows "15 of 80" as the hint. */
  max?: number
  ref?: Ref<HTMLInputElement>
}

/** The prototype's field(): a label, the box, and a line under it that does the talking. */
export function Field({ label, hint, prefix, status, message, max, value, defaultValue, onChange, 'aria-describedby': describedBy, ...input }: FieldProps) {
  const [typed, setTyped] = useState(String(defaultValue ?? ''))
  const id = useId()
  const said = `${id}-said`
  const hinted = `${id}-hint`
  const length = String(value ?? typed).length
  return (
    <label className={status ? `field s-${status}` : 'field'}>
      <span className="fl">
        <b id={`${id}-name`}>{label}</b>
        <small id={hinted}>{max ? `${length} of ${max}` : hint}</small>
      </span>
      <span className="fi">
        {prefix && <em>{prefix}</em>}
        <input
          autoComplete="off"
          // Named by the label alone: the hint, the counter and the message are not part of the name.
          aria-labelledby={`${id}-name`}
          aria-invalid={status === 'bad' || undefined}
          // The counter stays silent, or it would be read again at every key.
          aria-describedby={[!max && hint && hinted, describedBy, message && said].filter(Boolean).join(' ') || undefined}
          maxLength={max}
          value={value}
          defaultValue={defaultValue}
          onChange={(e) => {
            setTyped(e.target.value)
            onChange?.(e)
          }}
          {...input}
        />
        {status === 'ok' && <TickIcon />}
      </span>
      <span className="fu">
        <ZigLine />
      </span>
      {message && (
        <small className="fm" id={said}>
          {message}
        </small>
      )}
    </label>
  )
}
