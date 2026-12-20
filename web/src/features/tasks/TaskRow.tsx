import type { ReactNode } from 'react'
import type { TaskItem } from '../../api/types'
import { Badge, Checkbox, CourseDot } from '../../components/ui'
import { dueGroupKey } from '../../lib/dates'
import { formatDue } from './due'

export function TaskRow({
  task,
  now,
  onToggle,
  onEdit,
  actions,
}: {
  task: TaskItem
  now: Date
  onToggle: (task: TaskItem, completed: boolean) => void
  onEdit: (task: TaskItem) => void
  actions?: ReactNode
}) {
  const done = task.completedAt !== null
  const group = done ? null : dueGroupKey(task.dueAt, now)
  return (
    <li className={['task-row', done && 'task-row--done'].filter(Boolean).join(' ')}>
      <Checkbox
        checked={done}
        onChange={(e) => onToggle(task, e.target.checked)}
        aria-label={done ? `Mark "${task.title}" as not done` : `Mark "${task.title}" as done`}
      />
      <div className="task-row__main">
        <button type="button" className="task-row__title" onClick={() => onEdit(task)}>
          {task.title}
        </button>
        <div className="task-row__meta">
          {task.courseCode && (
            <span className="task-row__course">
              <CourseDot code={task.courseCode} /> {task.courseCode}
            </span>
          )}
          {task.dueAt && <span className="task-row__due">{formatDue(task.dueAt)}</span>}
          {group === 'overdue' && <Badge tone="warning">Overdue</Badge>}
          {group === 'today' && <Badge tone="accent">Due today</Badge>}
          {!done && task.priority === 'high' && <Badge>High priority</Badge>}
          {task.type !== 'assignment' && <span>{task.type}</span>}
          {task.seriesId && <span>Weekly</span>}
          {done && <span>Done</span>}
        </div>
      </div>
      {actions && <div className="task-row__actions">{actions}</div>}
    </li>
  )
}
