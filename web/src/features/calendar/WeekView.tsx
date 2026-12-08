import { Link } from 'react-router'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { courseColor } from '../../components/ui'
import {
  WEEK_END_HOUR,
  WEEK_START_HOUR,
  formatDayKey,
  slotLabel,
  slotsForDate,
  timeToMinutes,
  workloadForDay,
} from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'
import { formatManila } from '../../lib/dates'
import { DayList } from './DayPanel'
import { WorkloadMeter } from './WorkloadMeter'

const RANGE_MIN = WEEK_START_HOUR * 60
const RANGE_SPAN = (WEEK_END_HOUR - WEEK_START_HOUR) * 60
const HOURS = Array.from({ length: WEEK_END_HOUR - WEEK_START_HOUR + 1 }, (_, i) => WEEK_START_HOUR + i)

const pct = (minutes: number) => `${(Math.min(Math.max(minutes - RANGE_MIN, 0), RANGE_SPAN) / RANGE_SPAN) * 100}%`

interface WeekViewProps {
  days: DayKey[]
  today: DayKey
  tasksMap: Map<DayKey, TaskItem[]>
  slots: ScheduleSlot[]
  onOpenDay: (key: DayKey) => void
}

function hourLabel(hour: number) {
  return `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? 'AM' : 'PM'}`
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
        <div className="cal-week__hours" aria-hidden="true">
          {HOURS.slice(0, -1).map((h) => (
            <span key={h} style={{ top: pct(h * 60) }}>{hourLabel(h)}</span>
          ))}
        </div>
        {days.map((key) => {
          const tasks = (tasksMap.get(key) ?? []).filter((t) => !t.completedAt)
          return (
            <div key={key} className={['cal-week__col', key === today && 'is-today'].filter(Boolean).join(' ')} role="group" aria-label={formatDayKey(key, 'EEEE d MMMM')}>
              {HOURS.map((h) => (
                <span key={h} className="cal-week__line" style={{ top: pct(h * 60) }} aria-hidden="true" />
              ))}
              {slotsForDate(slots, key).map((slot) => (
                <div
                  key={slot.id}
                  className="cal-block"
                  style={{
                    top: pct(timeToMinutes(slot.startTime)),
                    height: `calc(${pct(timeToMinutes(slot.endTime))} - ${pct(timeToMinutes(slot.startTime))})`,
                    ['--block' as string]: courseColor(slot.courseCode),
                  }}
                >
                  <strong>{slot.courseCode}</strong>
                  <span>{slotLabel(slot)}</span>
                </div>
              ))}
              {tasks.map((task, index) => {
                const time = formatManila(task.dueAt!, 'HH:mm')
                // nudge markers that share a half hour so they do not cover each other
                const bucket = Math.floor(timeToMinutes(time) / 30)
                const stacked = tasks.slice(0, index).filter((t) => Math.floor(timeToMinutes(formatManila(t.dueAt!, 'HH:mm')) / 30) === bucket).length
                return (
                  <Link
                    key={task.id}
                    to="/tasks"
                    className="cal-marker"
                    style={{ top: `calc(${pct(timeToMinutes(time))} + ${stacked} * var(--space-6))`, ['--block' as string]: courseColor(task.courseCode) }}
                    title={`${task.title}, due ${time}`}
                  >
                    <span className="cal-marker__time">{time}</span> {task.title}
                  </Link>
                )
              })}
            </div>
          )
        })}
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
