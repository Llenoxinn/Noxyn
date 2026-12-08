import { useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { CourseDot, courseColor } from '../../components/ui'
import {
  addDays,
  formatDayKey,
  monthMatrix,
  monthOf,
  nextFocusKey,
  slotsForDate,
  workloadForDay,
} from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'
import { WorkloadMeter } from './WorkloadMeter'

const WEEKDAYS = [
  ['Sun', 'Sunday'],
  ['Mon', 'Monday'],
  ['Tue', 'Tuesday'],
  ['Wed', 'Wednesday'],
  ['Thu', 'Thursday'],
  ['Fri', 'Friday'],
  ['Sat', 'Saturday'],
]
const MAX_CHIPS = 3

export interface MonthGridProps {
  /** Any day in the month to show. */
  focusKey: DayKey
  today: DayKey
  tasksMap: Map<DayKey, TaskItem[]>
  slots: ScheduleSlot[]
  /** Called when arrow keys move the focused day (the page may change month). */
  onFocusKey: (key: DayKey) => void
  /** Enter, Space or click on a day. */
  onOpen: (key: DayKey) => void
}

export function MonthGrid({ focusKey, today, tasksMap, slots, onFocusKey, onOpen }: MonthGridProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef(false)
  const weeks = monthMatrix(focusKey)
  const month = monthOf(focusKey)

  useEffect(() => {
    if (!pendingFocus.current) return
    pendingFocus.current = false
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${focusKey}"]`)?.focus()
  }, [focusKey])

  function onKeyDown(event: KeyboardEvent, key: DayKey) {
    let next = nextFocusKey(key, event.key)
    if (event.key === 'Home') next = addDays(key, -weeks.flat().indexOf(key) % 7)
    if (event.key === 'End') next = addDays(key, 6 - (weeks.flat().indexOf(key) % 7))
    if (!next) return
    event.preventDefault()
    pendingFocus.current = true
    onFocusKey(next)
  }

  return (
    <div className="cal-month" role="grid" aria-label={`${formatDayKey(focusKey, 'MMMM yyyy')}, weeks start on Sunday`} ref={gridRef}>
      <div className="cal-month__head" role="row">
        {WEEKDAYS.map(([short, full]) => (
          <div key={full} role="columnheader" className="cal-month__dow">
            <abbr title={full}>{short}</abbr>
          </div>
        ))}
      </div>
      {weeks.map((week) => (
        <div className="cal-month__row" role="row" key={week[0]}>
          {week.map((key) => {
            const tasks = tasksMap.get(key) ?? []
            const classes = slotsForDate(slots, key)
            const load = workloadForDay(key, tasksMap, slots)
            const inMonth = monthOf(key) === month
            const isToday = key === today
            const label = [
              formatDayKey(key, 'EEEE d MMMM'),
              isToday ? 'today' : null,
              `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'} due`,
              `${classes.length} ${classes.length === 1 ? 'class' : 'classes'}`,
              `${load.label} workload`,
            ]
              .filter(Boolean)
              .join(', ')
            const courseCodes = [...new Set([...tasks.map((t) => t.courseCode), ...classes.map((c) => c.courseCode)])]
            return (
              <div role="gridcell" key={key} className="cal-month__cell" aria-selected={key === focusKey}>
                <button
                  type="button"
                  data-day={key}
                  className={['cal-day', !inMonth && 'is-outside', isToday && 'is-today'].filter(Boolean).join(' ')}
                  tabIndex={key === focusKey ? 0 : -1}
                  aria-label={label}
                  aria-current={isToday ? 'date' : undefined}
                  onClick={() => onOpen(key)}
                  onFocus={() => key !== focusKey && onFocusKey(key)}
                  onKeyDown={(event) => onKeyDown(event, key)}
                >
                  <span className="cal-day__num">{Number(key.slice(8))}</span>
                  <span className="cal-day__chips" aria-hidden="true">
                    {tasks.slice(0, MAX_CHIPS).map((task) => (
                      <span key={task.id} className={['cal-chip', task.completedAt && 'is-done'].filter(Boolean).join(' ')}>
                        <CourseDot code={task.courseCode} size={6} />
                        <span className="cal-chip__text">{task.title}</span>
                      </span>
                    ))}
                    {tasks.length > MAX_CHIPS && <span className="cal-chip__more">+{tasks.length - MAX_CHIPS}</span>}
                  </span>
                  <span className="cal-day__dots" aria-hidden="true">
                    {courseCodes.slice(0, 4).map((code) => (
                      <span key={code ?? 'none'} className="cal-day__dot" style={{ background: courseColor(code) }} />
                    ))}
                  </span>
                  <span className="cal-day__load" aria-hidden="true">
                    <WorkloadMeter workload={load} />
                  </span>
                </button>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
