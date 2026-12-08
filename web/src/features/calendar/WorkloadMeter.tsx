import type { Workload } from '../../lib/calendar'

/**
 * Workload as 3 bar segments (how many are filled) plus a text label.
 * Level is never colour alone: segment count and the word both carry it.
 */
export function WorkloadMeter({ workload, showSummary = false }: { workload: Workload; showSummary?: boolean }) {
  return (
    <span className={`cal-load cal-load--${workload.level}`}>
      <span className="cal-load__bars" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span key={n} className={n <= workload.bars ? 'is-on' : undefined} />
        ))}
      </span>
      <span className="cal-load__label">{workload.label}</span>
      {showSummary && <span className="cal-load__summary">{workload.summary}</span>}
    </span>
  )
}
