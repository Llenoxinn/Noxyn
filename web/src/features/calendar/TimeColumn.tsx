import { Link } from 'react-router'
import type { Ref } from 'react'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { courseColor } from '../../components/ui'
import {
  WEEK_END_HOUR,
  WEEK_START_HOUR,
  formatDayKey,
  minutesToPercent,
  minutesToTime,
  packColumns,
  slotLabel,
  slotsForDate,
  stackMarkers,
  timeToMinutes,
} from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'
import { formatManila } from '../../lib/dates'

const HOURS = Array.from({ length: WEEK_END_HOUR - WEEK_START_HOUR + 1 }, (_, i) => WEEK_START_HOUR + i)

/** Minutes a task marker covers vertically, used to stop markers from covering each other. */
const MARKER_GAP_MIN = 24

const pct = (minutes: number) => `${minutesToPercent(minutes)}%`

function hourLabel(hour: number) {
  return `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? 'AM' : 'PM'}`
}

/** The hour labels down the left of a time grid. */
export function HourAxis() {
  return (
    <div className="cal-week__hours" aria-hidden="true">
      {HOURS.slice(0, -1).map((h) => (
        <span key={h} style={{ top: pct(h * 60) }}>{hourLabel(h)}</span>
      ))}
    </div>
  )
}

interface TimeColumnProps {
  dayKey: DayKey
  today: DayKey
  /** Open tasks due this day. */
  tasks: TaskItem[]
  slots: ScheduleSlot[]
  /** Wide columns (day view) show the task title in the lane; narrow ones show the time only. */
  wide?: boolean
  /** Drop preview: snapped minutes where an inbox task would land. */
  preview?: number | null
  colRef?: Ref<HTMLDivElement>
}

/**
 * One day on the 7:00 to 21:00 grid. Classes sit on the left and are packed side by side when
 * they overlap; task markers live in their own narrow lane on the right, so they never cover a class.
 */
export function TimeColumn({ dayKey, today, tasks, slots, wide, preview, colRef }: TimeColumnProps) {
  const classes = slotsForDate(slots, dayKey)
  const packed = packColumns(classes.map((s) => ({ start: timeToMinutes(s.startTime), end: timeToMinutes(s.endTime) })))
  const times = tasks.map((t) => formatManila(t.dueAt!, 'HH:mm'))
  const tops = stackMarkers(times.map(timeToMinutes), MARKER_GAP_MIN)

  return (
    <div
      ref={colRef}
      className={['cal-week__col', dayKey === today && 'is-today', wide && 'cal-week__col--wide'].filter(Boolean).join(' ')}
      role="group"
      aria-label={formatDayKey(dayKey, 'EEEE d MMMM')}
      data-day={dayKey}
    >
      {HOURS.map((h) => (
        <span key={h} className="cal-week__line" style={{ top: pct(h * 60) }} aria-hidden="true" />
      ))}
      <div className="cal-col__classes">
        {classes.map((slot, i) => {
          const start = timeToMinutes(slot.startTime)
          const { col, cols } = packed[i]
          return (
            <div
              key={slot.id}
              className="cal-block"
              style={{
                top: pct(start),
                height: `${minutesToPercent(timeToMinutes(slot.endTime)) - minutesToPercent(start)}%`,
                left: `${(col / cols) * 100}%`,
                width: `${100 / cols}%`,
                ['--block' as string]: courseColor(slot.courseCode),
              }}
            >
              <strong>{slot.courseCode}</strong>
              <span>{slotLabel(slot)}</span>
            </div>
          )
        })}
      </div>
      <div className="cal-col__lane">
        {tasks.map((task, i) => (
          <Link
            key={task.id}
            to="/tasks"
            className="cal-marker"
            style={{ top: pct(tops[i]), ['--block' as string]: courseColor(task.courseCode) }}
            title={`${task.title}, due ${times[i]}`}
            aria-label={`${task.title}, due ${times[i]}`}
          >
            <span className="cal-marker__time">{times[i]}</span>
            {wide && <span className="cal-marker__title"> {task.title}</span>}
          </Link>
        ))}
      </div>
      {preview != null && (
        <div className="cal-drop" style={{ top: pct(preview) }} aria-hidden="true">
          <span className="cal-drop__time">{minutesToTime(preview)}</span>
        </div>
      )}
    </div>
  )
}
