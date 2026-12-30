import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useCompleteTask, useDeleteTask, useRestoreTask, useUpdateTask } from '../../api/hooks'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { TaskSheet } from '../../components/TaskSheet'
import { useToast } from '../../components/ui'
import { addDays, formatDayKey, slotsForDate, workloadForDay } from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'
import { formatManila, fromManilaInputValue } from '../../lib/dates'
import { dayLabel, daysFrom } from '../../lib/tags'
import { CourseMark } from '../../nx/Mark'
import { SecHead } from '../../nx/SecHead'
import { DoneRow, TaskRow } from '../../nx/TaskRow'
import type { RowTask } from '../../nx/TaskRow'
import { latestTask } from '../tasks/latestTask'
import { taskToInput } from '../tasks/useTaskActions'
import { AnyMark } from './draw'

interface DayListProps {
  day: DayKey
  now: Date
  slots: ScheduleSlot[]
  /** Open and finished tasks due on the day, open ones first. */
  tasks: TaskItem[]
}

const row = (t: TaskItem): RowTask => ({ ...t, kind: t.type })

/** The chosen day under the calendar: how full it is, its classes and what is due. */
export function DayList({ day, now, slots, tasks }: DayListProps) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const complete = useCompleteTask()
  const update = useUpdateTask()
  const remove = useDeleteTask()
  const restore = useRestoreTask()
  const [open, setOpen] = useState<number | null>(null)
  const [editing, setEditing] = useState<TaskItem>()

  const classes = slotsForDate(slots, day)
  const load = workloadForDay(day, new Map([[day, tasks]]), slots)
  const label = formatDayKey(day, 'EEE d MMM')

  const keep = () => document.querySelector<HTMLElement>('.daylist')?.focus({ preventScroll: true })
  const fail = () => toast({ message: 'That did not save', tone: 'danger' })
  const setDue = (task: TaskItem, dueAt: string | null) =>
    update.mutateAsync({ id: task.id, input: taskToInput(latestTask(qc, task), dueAt) })

  /** The prototype's later(): from the due day, or from today when it is already past, keeping the time. */
  function later(task: TaskItem, days: number) {
    const from = task.dueAt!
    const ahead = Math.max(daysFrom(from, now), 0) + days
    const to = fromManilaInputValue(`${addDays(formatManila(now, 'yyyy-MM-dd'), ahead)}T${formatManila(from, 'HH:mm')}`)
    keep()
    setDue(task, to).then(
      () =>
        toast({
          message: `Moved to ${dayLabel(ahead, now)}`,
          sub: task.title,
          mark: <AnyMark code={task.courseCode} size={21} />,
          action: { label: 'Undo', onClick: () => void setDue(task, from).catch(fail) },
        }),
      fail,
    )
  }

  function drop(task: TaskItem) {
    keep()
    remove.mutate(task.id, {
      onError: fail,
      onSuccess: () =>
        toast({
          message: 'Deleted',
          sub: task.title,
          mark: <AnyMark code={task.courseCode} size={21} />,
          action: { label: 'Undo', onClick: () => restore.mutate(task.id) },
        }),
    })
  }

  return (
    <section className="daylist" aria-label={`Day: ${label}`} tabIndex={-1}>
      <SecHead name="day/" note={label} />
      <p className="daymeter">
        <span className="lv" aria-hidden="true">
          {[3, 2, 1].map((n) => (
            <i key={n} className={n <= load.bars ? 'on' : undefined} />
          ))}
        </span>
        <b>{load.label}</b>
        <small>{load.summary}</small>
      </p>
      {classes.length || tasks.length ? (
        <ul className="tasks">
          {classes.map((s) => (
            <li key={`c${s.id}`} className="task">
              <Link className="mk" to={`/courses/${encodeURIComponent(s.courseCode)}`} aria-label={s.courseCode}>
                <CourseMark code={s.courseCode} />
              </Link>
              <div>
                <b>{s.kind === 'lab' ? `${s.courseCode} lab` : s.courseCode}</b>
                <small>{[`${s.startTime} to ${s.endTime}`, s.room].filter(Boolean).join(', ')}</small>
              </div>
            </li>
          ))}
          {tasks.map((task) =>
            task.completedAt ? (
              <DoneRow key={task.id} task={row(task)} onUndo={() => complete.mutate({ id: task.id, completed: false }, { onError: fail })} />
            ) : (
              <TaskRow
                key={task.id}
                task={row(task)}
                now={now}
                open={open === task.id}
                onMore={(yes) => setOpen(yes ? task.id : null)}
                onDone={() => complete.mutate({ id: task.id, completed: true }, { onError: fail })}
                onFocus={() => navigate(`/focus?task=${task.id}`)}
                onLater={(days) => later(task, days)}
                onEdit={() => setEditing(task)}
                onDelete={() => drop(task)}
              />
            ),
          )}
        </ul>
      ) : (
        <p className="mut">No class, nothing due.</p>
      )}
      {editing && <TaskSheet open task={editing} onClose={() => setEditing(undefined)} />}
    </section>
  )
}
