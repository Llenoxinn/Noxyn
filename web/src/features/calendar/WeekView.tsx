import type { ScheduleSlot, TaskItem } from '../../api/types'
import { formatDayKey, workloadForDay } from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'
import { DayList } from './DayPanel'
import { HourAxis, TimeColumn } from './TimeColumn'
import { WorkloadMeter } from './WorkloadMeter'

interface WeekViewProps {
  days: DayKey[]
  today: DayKey
  tasksMap: Map<DayKey, TaskItem[]>
  slots: ScheduleSlot[]
  onOpenDay: (key: DayKey) => void
}

/** Desktop week: 7 columns on a 7:00 to 21:00 time grid. Hidden under 768px (agenda shows instead). */
export function WeekGrid({ days, today, tasksMap, slots, onOpenDay }: WeekViewProps) {
  return (
    <div className="cal-week" role="group" aria-label="Week schedule">
      <div className="cal-week__head">
        <span />
        {days.map((key) => {
          const load = workloadForDay(key, tasksMap, slots)
          return (
            <button
              type="button"
              key={key}
              className={['cal-week__day', key === today && 'is-today'].filter(Boolean).join(' ')}
              aria-current={key === today ? 'date' : undefined}
              aria-label={`${formatDayKey(key, 'EEEE d MMMM')}, ${load.label} workload, ${load.summary}. Open day`}
              onClick={() => onOpenDay(key)}
            >
              <span className="cal-week__dow">{formatDayKey(key, 'EEE')}</span>
              <span className="cal-week__num">{Number(key.slice(8))}</span>
              <span className="cal-week__loadtxt" aria-hidden="true">
                <WorkloadMeter workload={load} />
                <span className="cal-load__summary">{load.summary}</span>
              </span>
            </button>
          )
        })}
      </div>
      <div className="cal-week__body">
        <HourAxis />
        {days.map((key) => (
          <TimeColumn key={key} dayKey={key} today={today} slots={slots} tasks={(tasksMap.get(key) ?? []).filter((t) => !t.completedAt)} />
        ))}
      </div>
    </div>
  )
}

/** Phone week: one row per day, classes then tasks. Hidden from 768px up. */
export function WeekAgenda({ days, today, tasksMap, slots, onOpenDay }: WeekViewProps) {
  return (
    <ol className="cal-agenda" aria-label="Week agenda">
      {days.map((key) => {
        const load = workloadForDay(key, tasksMap, slots)
        return (
          <li key={key} className={['cal-agenda__day', key === today && 'is-today'].filter(Boolean).join(' ')}>
            <div className="cal-agenda__head">
              <h3>
                {formatDayKey(key, 'EEE d MMM')}
                {key === today && <span className="cal-agenda__today"> · Today</span>}
              </h3>
              <WorkloadMeter workload={load} showSummary />
            </div>
            <DayList dayKey={key} tasks={tasksMap.get(key) ?? []} slots={slots} />
            <button type="button" className="cal-agenda__open" onClick={() => onOpenDay(key)}>
              Open {formatDayKey(key, 'EEEE')}
            </button>
          </li>
        )
      })}
    </ol>
  )
}
