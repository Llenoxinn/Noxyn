import type { PointerEvent } from 'react'
import type { TaskItem } from '../../api/types'
import { addDays, formatDayKey } from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'
import { Button } from '../../nx/Button'
import { SecHead } from '../../nx/SecHead'
import { AnyMark } from './draw'
import { lengthLabel, lengthOf, monthDays, weekOf, weekdayIndex } from './plan'

/** The month beside the week: the shown week is shaded, today is filled, a dot marks a due day. */
export function MiniMonth({ week, today, dueDays, onPick }: { week: DayKey[]; today: DayKey; dueDays: Set<DayKey>; onPick: (day: DayKey) => void }) {
  const anchor = week.includes(today) ? today : week[3]
  const month = anchor.slice(0, 7)
  const days = monthDays(anchor)
  const first = weekOf(days[0])[0]
  const lead = weekdayIndex(days[0])
  const rows = Math.max(5, Math.ceil((lead + days.length) / 7))
  return (
    <div className="minim">
      {/* The prototype writes this one as a div, not a header. */}
      <div className="sec">
        <h2>{formatDayKey(anchor, 'MMMM')}</h2>
        <span>{anchor.slice(0, 4)}</span>
      </div>
      <div className="mg">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <small key={i}>{d}</small>
        ))}
        {Array.from({ length: rows * 7 }, (_, i) => {
          const day = addDays(first, i)
          const dim = day.slice(0, 7) !== month
          const cls = [week.includes(day) && 'in', day === today && 'now', dim && 'dim'].filter(Boolean).join(' ')
          return (
            <button key={day} type="button" className={cls} aria-label={`Week of ${formatDayKey(day, 'd MMMM')}`} onClick={() => onPick(day)}>
              {Number(day.slice(8))}
              {!dim && dueDays.has(day) && <i />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

interface InboxProps {
  tasks: TaskItem[]
  lifted?: number
  onGrab: (e: PointerEvent<HTMLElement>, task: TaskItem) => void
  onFit: (task: TaskItem, index: number) => void
}

export function Inbox({ tasks, lifted, onGrab, onFit }: InboxProps) {
  return (
    <div className="inbox">
      <SecHead name="inbox/" note={tasks.length ? `${tasks.length} without a time` : ''} />
      {tasks.length ? (
        <>
          <ul>
            {tasks.map((task, i) => (
              <li key={task.id} data-in={task.id} className={lifted === task.id ? 'lift' : undefined} onPointerDown={(e) => {
                // A swipe on the row scrolls the page: a finger or pen drags by the grip only.
                if ((e.pointerType === 'touch' || e.pointerType === 'pen') && !(e.target as Element).closest('.griphit')) return
                onGrab(e, task)
              }}>
                <i className="griphit" aria-hidden="true" />
                <svg className="grip" viewBox="0 0 6 14" width="6" height="14" aria-hidden="true">
                  <path d="M0 0h2v2H0zM4 0h2v2H4zM0 6h2v2H0zM4 6h2v2H4zM0 12h2v2H0zM4 12h2v2H4z" />
                </svg>
                <AnyMark code={task.courseCode} size={21} />
                <span>
                  <b>{task.title}</b>
                  <small>about {lengthLabel(lengthOf(task))}</small>
                </span>
                <Button variant="sec" size="sm" aria-label={`Fit it in: ${task.title}`} onClick={() => onFit(task, i)}>
                  Fit it in
                </Button>
              </li>
            ))}
          </ul>
          <p className="mut">Drag one onto the week, or let Noxyn find the next free gap.</p>
        </>
      ) : (
        <p className="mut">
          <b>Everything has a time.</b>
          <br />
          New tasks without one wait here.
        </p>
      )}
    </div>
  )
}
