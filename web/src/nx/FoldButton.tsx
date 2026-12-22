import { useEffect, useRef } from 'react'
import { foldButton } from './fold'

interface FoldButtonProps {
  label: string
  /** The save. Throwing or rejecting shows "That didn't save. Try again". */
  run: () => unknown
  doneLabel?: string
  className?: string
  disabled?: boolean
}

/** The fold Save button. Its insides are drawn by fold.ts, so React gives it no children. */
export function FoldButton({ label, run, doneLabel = 'Saved', className = 'btn pri', disabled }: FoldButtonProps) {
  const button = useRef<HTMLButtonElement>(null)
  const fold = useRef<ReturnType<typeof foldButton> | null>(null)
  const latest = useRef({ label, run })
  useEffect(() => {
    latest.current = { label, run }
    fold.current?.relabel()
  }, [label, run])
  useEffect(() => {
    const f = foldButton(
      button.current!,
      () => latest.current.label,
      () => latest.current.run(),
      doneLabel,
    )
    fold.current = f
    return f.stop
  }, [doneLabel])
  return <button ref={button} type="button" className={className} disabled={disabled} />
}
