import { useState } from 'react'
import type { TaskItem } from '../../api/types'
import { Button } from '../../components/ui'
import { endOfManilaDate, endOfManilaDay } from './due'

/** "N overdue · Reschedule all to Today / Tomorrow / Pick date". Quiet, one bar. */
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
    <div className="triage" role="group" aria-label="Overdue triage">
      <span className="triage__label">{tasks.length} overdue</span>
      <div className="triage__actions">
        <span id="triage-lead">Reschedule all to</span>
        <Button size="sm" aria-describedby="triage-lead" onClick={() => onReschedule(tasks, endOfManilaDay(now, 0), 'today')}>
          Today
        </Button>
        <Button size="sm" aria-describedby="triage-lead" onClick={() => onReschedule(tasks, endOfManilaDay(now, 1), 'tomorrow')}>
          Tomorrow
        </Button>
        {picking ? (
          <input
            type="date"
            className="ui-control triage__date"
            aria-label="Pick a new due date for all overdue tasks"
            data-autofocus
            onChange={(e) => {
              if (!e.target.value) return
              onReschedule(tasks, endOfManilaDate(e.target.value), e.target.value)
              setPicking(false)
            }}
            onBlur={() => setPicking(false)}
          />
        ) : (
          <Button size="sm" aria-describedby="triage-lead" onClick={() => setPicking(true)}>
            Pick date
          </Button>
        )}
      </div>
    </div>
  )
}
