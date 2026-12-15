import { Link, useLocation } from 'react-router'
import { Pause, Timer } from 'lucide-react'
import { formatClock } from './focusLib'
import { useFocusTimer } from './FocusTimerContext'
import './focus.css'

/** Compact timer in the corner while a block is active. Click to open /focus. */
export function FocusPill() {
  const { state, remainingMs } = useFocusTimer()
  const { pathname } = useLocation()
  if (state.phase === 'idle' || pathname === '/focus') return null

  const clock = formatClock(remainingMs)
  const label = state.phase === 'break' ? 'Break' : state.phase === 'paused' ? 'Paused' : 'Focus'
  return (
    <Link to="/focus" className={`focus-pill focus-pill--${state.phase}`} aria-label={`${label} timer, ${clock} left. Open focus page`}>
      {state.phase === 'paused' ? <Pause size={14} aria-hidden="true" /> : <Timer size={14} aria-hidden="true" />}
      <span className="focus-pill__time">{clock}</span>
    </Link>
  )
}
