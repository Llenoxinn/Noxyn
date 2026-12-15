import { useEffect, useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { TaskItem } from '../../api/types'
import { Button, Sheet } from '../../components/ui'
import { formatDayKey, slotOptions } from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'

const OPTIONS = slotOptions()
const DEFAULT_MINUTES = 9 * 60

const labelFor = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`

interface SchedulePickerProps {
  task: TaskItem | null
  dayKey: DayKey
  onClose: () => void
  onPlace: (task: TaskItem, minutes: number) => void
}

/**
 * Keyboard and touch way to time-block an inbox task: a listbox of 15-minute slots.
 * Arrow keys move, Enter places. Opens as a bottom sheet under 768px.
 */
export function SchedulePicker({ task, dayKey, onClose, onPlace }: SchedulePickerProps) {
  return task ? <PickerSheet key={task.id} task={task} dayKey={dayKey} onClose={onClose} onPlace={onPlace} /> : null
}

function PickerSheet({ task, dayKey, onClose, onPlace }: SchedulePickerProps & { task: TaskItem }) {
  const [active, setActive] = useState(DEFAULT_MINUTES)
  const listId = useId()

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: 'nearest' })
  }, [active, listId])

  const place = () => {
    onPlace(task, active)
    onClose()
  }

  function onKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    const index = OPTIONS.indexOf(active)
    const move = (to: number) => {
      event.preventDefault()
      setActive(OPTIONS[Math.min(Math.max(to, 0), OPTIONS.length - 1)])
    }
    switch (event.key) {
      case 'ArrowDown': return move(index + 1)
      case 'ArrowUp': return move(index - 1)
      case 'PageDown': return move(index + 4)
      case 'PageUp': return move(index - 4)
      case 'Home': return move(0)
      case 'End': return move(OPTIONS.length - 1)
      case 'Enter':
        event.preventDefault()
        event.stopPropagation()
        return place()
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Schedule"
      description={`${task.title} on ${formatDayKey(dayKey, 'EEEE d MMMM')}. Pick a start time.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={place}>Schedule at {labelFor(active)}</Button>
        </>
      }
    >
      <ul
        className="cal-picker"
        role="listbox"
        tabIndex={0}
        data-autofocus
        aria-label="Start time"
        aria-activedescendant={`${listId}-${active}`}
        onKeyDown={onKeyDown}
      >
        {OPTIONS.map((minutes) => (
          <li
            key={minutes}
            id={`${listId}-${minutes}`}
            role="option"
            aria-selected={minutes === active}
            className={['cal-picker__opt', minutes === active && 'is-active'].filter(Boolean).join(' ')}
            onClick={() => setActive(minutes)}
            onDoubleClick={place}
          >
            {labelFor(minutes)}
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
