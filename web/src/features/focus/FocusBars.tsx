import { courseColor } from '../../components/ui'
import { formatMinutes } from './focusLib'
import type { FocusStats } from './focusApi'

/** Horizontal bars, one row per course, labelled directly (no legend). The text carries the value; the bar is decoration. */
export function FocusBars({ stats }: { stats: FocusStats }) {
  const rows = stats.byCourse
  const max = Math.max(1, ...rows.map((r) => r.minutes))
  return (
    <ul className="focus-bars" role="list">
      {rows.map((row) => (
        <li key={row.courseCode ?? 'none'} className="focus-bars__row">
          <span className="focus-bars__label">{row.courseCode ?? 'No course'}</span>
          <span className="focus-bars__track" aria-hidden="true">
            <span className="focus-bars__fill" style={{ transform: `scaleX(${row.minutes / max})`, background: courseColor(row.courseCode) }} />
          </span>
          <span className="focus-bars__value">{formatMinutes(row.minutes)}</span>
        </li>
      ))}
    </ul>
  )
}
