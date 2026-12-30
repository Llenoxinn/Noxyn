import type { TaskItem } from '../../api/types'
import { DoneRow, TaskRow } from '../../nx/TaskRow'
import { kindOf } from './groups'
import type { RowActions } from './useRowActions'

/** The prototype's <ul class="tasks"> of open rows. */
export function TaskList({ tasks, now, actions }: { tasks: TaskItem[]; now: Date; actions: RowActions }) {
  return (
    <ul className="tasks">
      {tasks.map((t) => (
        <TaskRow
          key={t.id}
          task={{ ...t, kind: kindOf(t) }}
          now={now}
          open={actions.openId === t.id}
          onMore={(open) => actions.setOpenId(open ? t.id : null)}
          onDone={() => actions.setDone(t, true)}
          onFocus={() => actions.focusOn(t)}
          onLater={(days) => actions.later(t, days)}
          onEdit={() => actions.setEditing(t)}
          onDelete={() => actions.del(t)}
        />
      ))}
    </ul>
  )
}

export function DoneList({ tasks, actions }: { tasks: TaskItem[]; actions: RowActions }) {
  return (
    <ul className="tasks">
      {tasks.map((t) => (
        <DoneRow key={t.id} task={{ ...t, kind: kindOf(t) }} onUndo={() => actions.setDone(t, false)} />
      ))}
    </ul>
  )
}
