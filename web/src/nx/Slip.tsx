import type { ReactNode } from 'react'
import { BackIcon, TickIcon, TornEdge } from './icons'

interface SlipProps {
  title: ReactNode
  sub?: ReactNode
  /** Replaces the tick, e.g. a course mark. */
  mark?: ReactNode
  bad?: boolean
  /** The button's word; "Undo" gets the back arrow. */
  action?: string
  onAction?: () => void
  role?: string
}

/** The prototype's slipHtml(): a printed message with a torn edge. */
export function Slip({ title, sub, mark, bad, action, onAction, role }: SlipProps) {
  return (
    <>
      <div className={bad ? 'slipin bad' : 'slipin'} role={role}>
        <span className="slipm">{mark ?? (bad ? <b>!</b> : <TickIcon />)}</span>
        <span>
          <b>{title}</b>
          {sub && <small>{sub}</small>}
        </span>
        {action && (
          <button type="button" className="undo" onClick={onAction}>
            {action === 'Undo' && <BackIcon />}
            {action}
          </button>
        )}
      </div>
      <TornEdge />
    </>
  )
}
