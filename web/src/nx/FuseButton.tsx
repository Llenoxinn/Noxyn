import { useRef } from 'react'
import type { ReactNode } from 'react'
import { Sound } from '../lib/sound'
import { useFuse } from './useFuse'

interface FuseButtonProps {
  /** What the button says at rest. */
  children: ReactNode
  /** What it says while the fuse burns, before "Undo". */
  done: ReactNode
  /** Classes at rest, e.g. "btn sec". */
  className: string
  onDo?: () => void
  onUndo?: () => void
  /** The fuse burned out: now do it. */
  onEnd?: () => void
  ms?: number
}

/** The prototype's fuseButton(): press it, and for 5 s a second press takes it back. */
export function FuseButton({ children, done, className, onDo, onUndo, onEnd, ms }: FuseButtonProps) {
  const button = useRef<HTMLButtonElement>(null)
  const { lit, light, snuff } = useFuse(button, () => onEnd?.(), ms)
  return (
    <button
      ref={button}
      type="button"
      className={lit ? `${className} armed` : className}
      onClick={() => {
        if (lit) {
          snuff()
          Sound.play('undo')
          onUndo?.()
          return
        }
        light()
        Sound.play('done')
        onDo?.()
      }}
    >
      {lit ? (
        <>
          <span>{done}</span>
          <b>Undo</b>
        </>
      ) : (
        children
      )}
    </button>
  )
}
