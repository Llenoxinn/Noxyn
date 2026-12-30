import { useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { formatDayKey, nextFocusKey, slotsForDate } from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'
import { AnyMark } from './draw'
import { monthDays, weekdayIndex } from './plan'

interface MonthViewProps {
  focus: DayKey
  today: DayKey
  slots: ScheduleSlot[]
  due: Map<DayKey, TaskItem[]>
  done: Map<DayKey, TaskItem[]>
  /** Arrow keys moved to another day (maybe in another month). */
  onFocus: (day: DayKey) => void
  onOpen: (day: DayKey) => void
}

export function MonthView({ focus, today, slots, due, done, onFocus, onOpen }: MonthViewProps) {
  const grid = useRef<HTMLDivElement>(null)
  const keyed = useRef(false)
  useEffect(() => {
    if (!keyed.current) return
    keyed.current = false
    grid.current?.querySelector<HTMLElement>(`[data-day="${focus}"]`)?.focus()
  }, [focus])

  function onKeyDown(e: KeyboardEvent, day: DayKey) {
    const next = nextFocusKey(day, e.key)
    if (!next) return
    e.preventDefault()
    keyed.current = true
    onFocus(next)
  }

  return (
    <div className="month" ref={grid}>
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
        <small key={d}>{d}</small>
      ))}
      {monthDays(focus).map((day, i) => {
        const classes = slotsForDate(slots, day)
        const tasks = due.get(day) ?? []
        const finished = done.get(day) ?? []
        // One name per day: what is still due, else what was finished.
        const first = tasks[0] ?? finished[0]
        const label = [
          formatDayKey(day, 'EEEE d MMMM'),
          day === today && 'today',
          `${classes.length} ${classes.length === 1 ? 'class' : 'classes'}`,
          `${tasks.length} due`,
          finished.length > 0 && `${finished.length} done`,
          first?.title,
        ]
        return (
          <button
            key={day}
            type="button"
            data-day={day}
            className={day === today ? 'now' : day < today ? 'past' : undefined}
            style={i === 0 ? { gridColumnStart: weekdayIndex(day) + 1 } : undefined}
            tabIndex={day === focus ? 0 : -1}
            aria-label={label.filter(Boolean).join(', ')}
            aria-current={day === today ? 'date' : undefined}
            onClick={() => onOpen(day)}
            onKeyDown={(e) => onKeyDown(e, day)}
          >
            <b>{Number(day.slice(8))}</b>
            <span>
              {classes.map((s) => (
                <AnyMark key={s.id} code={s.courseCode} />
              ))}
            </span>
            {first && <em className={first.completedAt ? 'done' : undefined}>{first.title}</em>}
          </button>
        )
      })}
    </div>
  )
}
