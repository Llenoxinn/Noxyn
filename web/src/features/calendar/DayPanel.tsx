import { Link } from 'react-router'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { Badge, CourseDot, Sheet } from '../../components/ui'
import { formatDayKey, slotLabel, slotsForDate, workloadForDay } from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'
import { formatManila } from '../../lib/dates'
import { WorkloadMeter } from './WorkloadMeter'

/** Tasks and classes for one day. Used in the side sheet and the mobile week agenda. */
export function DayList({ dayKey, tasks, slots }: { dayKey: DayKey; tasks: TaskItem[]; slots: ScheduleSlot[] }) {
  const classes = slotsForDate(slots, dayKey)
  return (
    <div className="cal-daylist">
      <section aria-label="Classes">
        <h3 className="cal-daylist__h">Classes</h3>
        {classes.length === 0 ? (
          <p className="cal-daylist__empty">No classes.</p>
        ) : (
          <ul className="cal-daylist__list">
            {classes.map((slot) => (
              <li key={slot.id} className="cal-row">
                <CourseDot code={slot.courseCode} size={10} />
                <span className="cal-row__main">
                  <strong>{slot.courseCode}</strong>
                  <span className="cal-row__sub">{slotLabel(slot)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-label="Tasks due">
        <h3 className="cal-daylist__h">Due</h3>
        {tasks.length === 0 ? (
          <p className="cal-daylist__empty">Nothing due.</p>
        ) : (
          <ul className="cal-daylist__list">
            {tasks.map((task) => (
              <li key={task.id} className="cal-row">
                <CourseDot code={task.courseCode} size={10} />
                <Link to="/tasks" className={['cal-row__main', 'cal-row__link', task.completedAt && 'is-done'].filter(Boolean).join(' ')}>
                  <strong>{task.title}</strong>
                  <span className="cal-row__sub">
                    {formatManila(task.dueAt!, 'h:mm a')}
                    {task.courseCode ? ` · ${task.courseCode}` : ''}
                  </span>
                </Link>
                {task.completedAt && <Badge tone="success">Done</Badge>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export function DayPanel({
  dayKey,
  onClose,
  tasksMap,
  slots,
}: {
  dayKey: DayKey | null
  onClose: () => void
  tasksMap: Map<DayKey, TaskItem[]>
  slots: ScheduleSlot[]
}) {
  const open = dayKey !== null
  const key = dayKey ?? '2000-01-01'
  const load = workloadForDay(key, tasksMap, slots)
  return (
    <Sheet open={open} onClose={onClose} title={open ? formatDayKey(key, 'EEEE, d MMMM yyyy') : 'Day'}>
      {open && (
        <>
          <p className="cal-panel__load">
            <WorkloadMeter workload={load} showSummary />
          </p>
          <DayList dayKey={key} tasks={tasksMap.get(key) ?? []} slots={slots} />
        </>
      )}
    </Sheet>
  )
}
