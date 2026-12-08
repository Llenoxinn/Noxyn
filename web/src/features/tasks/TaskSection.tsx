import { useState } from 'react'
import type { ReactNode } from 'react'
import type { TaskItem } from '../../api/types'
import { TaskRow } from './TaskRow'

const CAP = 5

/** A titled list of tasks, capped at 5 rows with "Show N more". Empty sections show `empty` text. */
export function TaskSection({
  title,
  tasks,
  now,
  empty,
  onToggle,
  onEdit,
  rowActions,
  above,
  cap = CAP,
}: {
  title: string
  tasks: TaskItem[]
  now: Date
  empty: string
  onToggle: (task: TaskItem, completed: boolean) => void
  onEdit: (task: TaskItem) => void
  rowActions?: (task: TaskItem) => ReactNode
  above?: ReactNode
  cap?: number
}) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? tasks : tasks.slice(0, cap)
  const hidden = tasks.length - shown.length
  return (
    <section className="task-section" aria-label={title}>
      <div className="task-section__head">
        <h2>{title}</h2>
        {tasks.length > 0 && <span className="task-section__count">{tasks.length}</span>}
      </div>
      {above}
      {tasks.length === 0 ? (
        <p className="task-section__empty">{empty}</p>
      ) : (
        <ul className="task-list">
          {shown.map((t) => (
            <TaskRow key={t.id} task={t} now={now} onToggle={onToggle} onEdit={onEdit} actions={rowActions?.(t)} />
          ))}
        </ul>
      )}
      {hidden > 0 && (
        <button type="button" className="task-section__more" onClick={() => setExpanded(true)}>
          Show {hidden} more
        </button>
      )}
      {expanded && tasks.length > cap && (
        <button type="button" className="task-section__more" onClick={() => setExpanded(false)}>
          Show fewer
        </button>
      )}
    </section>
  )
}
