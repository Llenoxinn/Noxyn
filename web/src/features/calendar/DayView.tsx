import { ChevronDown } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { CourseDot } from '../../components/ui'
import { formatDayKey, minutesToDueAt, minutesToTime, workloadForDay } from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'
import { DayList } from './DayPanel'
import { SchedulePicker } from './SchedulePicker'
import { HourAxis, TimeColumn } from './TimeColumn'
import { WorkloadMeter } from './WorkloadMeter'
import { useInboxDrag } from './useInboxDrag'
import { useScheduleTask } from './useScheduleTask'

interface DayViewProps {
  dayKey: DayKey
  today: DayKey
  tasksMap: Map<DayKey, TaskItem[]>
  slots: ScheduleSlot[]
  /** Open tasks with no due date. */
  inbox: TaskItem[]
}

/**
 * Day view: a 7:00 to 21:00 time grid plus the Inbox of undated tasks.
 * Desktop: drag an inbox task onto the grid, or press Enter on it and pick a time.
 * Phone: the grid gives way to the day list; the Inbox collapses above it and a tap opens the Schedule sheet.
 */
export function DayView({ dayKey, today, tasksMap, slots, inbox }: DayViewProps) {
  const schedule = useScheduleTask()
  const columnRef = useRef<HTMLDivElement>(null)
  const [picking, setPicking] = useState<TaskItem | null>(null)
  const [expanded, setExpanded] = useState(true)
  const bodyId = useId()
  const hintId = useId()

  const place = (task: TaskItem, minutes: number) => schedule(task, minutesToDueAt(dayKey, minutes))
  const { drag, onPointerDown, consumeClick } = useInboxDrag(columnRef, place)

  const dayTasks = tasksMap.get(dayKey) ?? []
  const load = workloadForDay(dayKey, tasksMap, slots)
  const preview = drag?.minutes ?? null

  return (
    <div className="cal-dayview">
      <section className="cal-inbox" aria-labelledby={`${bodyId}-h`}>
        <h3 className="cal-inbox__h" id={`${bodyId}-h`}>
          <button type="button" className="cal-inbox__toggle" aria-expanded={expanded} aria-controls={bodyId} onClick={() => setExpanded((v) => !v)}>
            <span>Inbox</span>
            <span className="cal-inbox__count">{inbox.length}</span>
            <ChevronDown size={16} className="cal-inbox__chev" aria-hidden="true" />
          </button>
        </h3>
        <div id={bodyId} className="cal-inbox__body" hidden={!expanded}>
          <p id={hintId} className="cal-inbox__hint">Tasks with no due date. Drag one onto the day, or press Enter to pick a time.</p>
          {inbox.length === 0 ? (
            <p className="cal-daylist__empty">Nothing waiting. Every open task has a date.</p>
          ) : (
            <ul className="cal-inbox__list" aria-describedby={hintId}>
              {inbox.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    className={['cal-inbox__item', drag?.task.id === task.id && 'is-dragging'].filter(Boolean).join(' ')}
                    aria-haspopup="dialog"
                    onPointerDown={(e) => onPointerDown(task, e)}
                    onClick={() => {
                      if (!consumeClick()) setPicking(task)
                    }}
                  >
                    <CourseDot code={task.courseCode} size={10} />
                    <span className="cal-inbox__text">
                      <strong>{task.title}</strong>
                      {task.courseCode && <span className="cal-row__sub">{task.courseCode}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <div className="cal-week cal-week--day" role="group" aria-label="Day schedule">
        <div className="cal-week__head">
          <span />
          <div className={['cal-week__day', dayKey === today && 'is-today'].filter(Boolean).join(' ')}>
            <span className="cal-week__dow">{formatDayKey(dayKey, 'EEEE')}</span>
            <span className="cal-week__num">{Number(dayKey.slice(8))}</span>
            <span className="cal-week__loadtxt">
              <WorkloadMeter workload={load} showSummary />
            </span>
          </div>
        </div>
        <div className="cal-week__body">
          <HourAxis />
          <TimeColumn
            colRef={columnRef}
            dayKey={dayKey}
            today={today}
            slots={slots}
            tasks={dayTasks.filter((t) => !t.completedAt)}
            wide
            preview={preview}
          />
        </div>
      </div>

      <div className="cal-dayview__list">
        <DayList dayKey={dayKey} tasks={dayTasks} slots={slots} />
      </div>

      {drag && drag.minutes != null && (
        <p className="sr-only" role="status">Drop at {minutesToTime(drag.minutes)}</p>
      )}
      {drag && (
        <div className="cal-ghost" style={{ left: drag.x + 14, top: drag.y + 14 }} aria-hidden="true">
          <strong>{drag.task.title}</strong>
          <span>{drag.minutes != null ? minutesToTime(drag.minutes) : 'Drop on the day'}</span>
        </div>
      )}

      <SchedulePicker task={picking} dayKey={dayKey} onClose={() => setPicking(null)} onPlace={place} />
    </div>
  )
}
