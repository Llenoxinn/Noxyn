import { useState } from 'react'
import type { TaskItem } from '../../api/types'
import { endOfManilaDate, endOfManilaDay } from './due'

/** Moves every late task at once, to tomorrow or a picked date. Today's own button is "Move to today". */
export function OverdueTriageBar({
  tasks,
  now,
  onReschedule,
}: {
  tasks: TaskItem[]
  now: Date
  onReschedule: (tasks: TaskItem[], dueAt: string, label: string) => void
}) {
  const [picking, setPicking] = useState(false)
  if (tasks.length === 0) return null
  return (
    <div className="acts" role="group" aria-label="Overdue triage">
      <small id="triage-lead">Reschedule all to</small>
      <button type="button" className="btn sec sm" aria-describedby="triage-lead" onClick={() => onReschedule(tasks, endOfManilaDay(now, 1), 'tomorrow')}>
        Tomorrow
      </button>
      {picking ? (
        <input
          type="date"
          className="inp"
          aria-label="Pick a new due date for all overdue tasks"
          autoFocus
          onChange={(e) => {
            if (!e.target.value) return
            onReschedule(tasks, endOfManilaDate(e.target.value), e.target.value)
            setPicking(false)
          }}
          onBlur={() => setPicking(false)}
        />
      ) : (
        <button type="button" className="btn sec sm" aria-describedby="triage-lead" onClick={() => setPicking(true)}>
          Pick date
        </button>
      )}
    </div>
  )
}
