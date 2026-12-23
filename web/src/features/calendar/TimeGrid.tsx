import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react'
import { Link } from 'react-router'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { formatDayKey, minutesToTime, packColumns, slotsForDate, timeToMinutes } from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'
import { AnyMark, CloseIcon } from './draw'
import { paint } from './hooks'
import { GRID_END, GRID_START, HOUR_PX, hoursOf, minutesOfDay } from './plan'
import type { Block } from './plan'
import type { Drag } from './useDrag'

const HOURS = (GRID_END - GRID_START) / 60
const HEIGHT = HOURS * HOUR_PX
const pad = (n: number) => String(n).padStart(2, '0')
const y = (minutes: number) => ((minutes - GRID_START) / 60) * HOUR_PX

/** A block's place in its column, kept inside the grid even when the time is not. */
function place(start: number, end: number): CSSProperties {
  const top = y(Math.min(Math.max(start, GRID_START), GRID_END - 30))
  const bottom = y(Math.max(Math.min(end, GRID_END), GRID_START + 30))
  return { top, height: Math.max(bottom - top, HOUR_PX / 2) - 3 }
}

export interface TimeGridProps {
  view: 'week' | 'day'
  days: DayKey[]
  today: DayKey
  /** Minutes after Manila midnight. */
  now: number
  slots: ScheduleSlot[]
  blocks: Block[]
  /** Open tasks due on a day, by time. */
  due: Map<DayKey, TaskItem[]>
  /** Finished tasks, shown struck through on the day they were due. */
  done: Map<DayKey, TaskItem[]>
  /** The day the list under the week shows; with onPick the day headers choose it. */
  selected?: DayKey
  onPick?: (day: DayKey) => void
  drag: Drag | null
  onGrab: (e: PointerEvent<HTMLElement>, block: Block) => void
  onKey: (e: KeyboardEvent<HTMLElement>, block: Block) => void
  onUnplan: (block: Block) => void
}

export function TimeGrid({ view, days, today, now, slots, blocks, due, drag, onGrab, onKey, onUnplan, done, selected, onPick }: TimeGridProps) {
  const showNow = days.includes(today)
  const inGrid = now >= GRID_START && now <= GRID_END
  return (
    <div className="calwrap">
      <div className={`cal ${view}`} style={{ '--n': days.length } as CSSProperties}>
        <div className="hrs">
          <div className="corner" />
          <div className="lane-l">due</div>
          <div className="slots">
            {Array.from({ length: HOURS }, (_, i) =>
              i && !(showNow && Math.abs(GRID_START + i * 60 - now) < 24) ? (
                <span key={i} style={{ top: i * HOUR_PX }}>{`${pad(GRID_START / 60 + i)}:00`}</span>
              ) : null,
            )}
            {showNow && inGrid && (
              <b className="nowt" style={{ top: y(now) }}>
                {minutesToTime(now)}
              </b>
            )}
          </div>
        </div>
        {days.map((day) => (
          <Day
            key={day}
            day={day}
            isToday={day === today}
            gone={day < today}
            now={now}
            line={showNow && inGrid}
            slots={slots}
            blocks={blocks.filter((b) => b.day === day)}
            due={due.get(day) ?? []}
            done={done.get(day) ?? []}
            picked={day === selected}
            onPick={onPick}
            drag={drag}
            onGrab={onGrab}
            onKey={onKey}
            onUnplan={onUnplan}
          />
        ))}
      </div>
      <p className="sr-only" id="plan-keys">
        Arrow keys move a planned block. Shift with up or down changes its length. Delete puts it back in the inbox.
      </p>
    </div>
  )
}

interface DayProps extends Pick<TimeGridProps, 'slots' | 'blocks' | 'drag' | 'onGrab' | 'onKey' | 'onUnplan' | 'onPick' | 'now'> {
  done: TaskItem[]
  picked: boolean
  day: DayKey
  isToday: boolean
  gone: boolean
  line: boolean
  due: TaskItem[]
}

function Day({ day, isToday, gone, now, line, slots, blocks, due, done, picked, drag, onGrab, onKey, onUnplan, onPick }: DayProps) {
  const classes = slotsForDate(slots, day)
  const minutes = classes.reduce((sum, s) => sum + timeToMinutes(s.endTime) - timeToMinutes(s.startTime), 0)
  // Blocks that overlap (two classes, or a class added over a plan) share the column side by side.
  const packed = packColumns([
    ...classes.map((s) => ({ start: timeToMinutes(s.startTime), end: timeToMinutes(s.endTime) })),
    ...blocks,
  ])
  const share = (i: number): CSSProperties => {
    const { col, cols } = packed[i]
    if (cols === 1) return {}
    return { insetInlineStart: `calc(${(col / cols) * 100}% + 4px)`, insetInlineEnd: `calc(${((cols - col - 1) / cols) * 100}% + 4px)` }
  }
  const ghost = drag?.at?.day === day ? drag.at : null

  return (
    <div className={['day', isToday && 'now', gone && 'gone'].filter(Boolean).join(' ')} data-d={day}>
      <header>
        <span>{formatDayKey(day, 'EEE')}</span>
        <b>{Number(day.slice(8))}</b>
        <small>{minutes ? `${hoursOf(minutes)} h of class` : 'no class'}</small>
        {onPick && (
          <button
            type="button"
            className="pick-day"
            aria-pressed={picked}
            aria-label={`Show ${formatDayKey(day, 'EEEE d MMMM')} in the day list`}
            onClick={() => onPick(day)}
          />
        )}
      </header>
      <div className="lane">
        {[...due, ...done].map((task) => (
          <Link key={task.id} to="/tasks" className={task.completedAt ? 'duec done' : 'duec'} style={paint(task.courseCode)} title={task.title}>
            <AnyMark code={task.courseCode} />
            <span>{task.title}</span>
            {task.completedAt && <i className="sr-only">, done</i>}
            <time>{minutesToTime(minutesOfDay(task.dueAt!))}</time>
          </Link>
        ))}
      </div>
      <div className="slots" data-slots>
        {Array.from({ length: HOURS - 1 }, (_, i) => (
          <u key={i} style={{ top: (i + 1) * HOUR_PX }} />
        ))}
        {isToday && <div className="gonebg" style={{ height: Math.min(Math.max(y(now), 0), HEIGHT) }} />}
        {classes.map((s, i) => {
          const start = timeToMinutes(s.startTime)
          const end = timeToMinutes(s.endTime)
          const on = isToday && now >= start && now < end
          const cls = ['blk', isToday && end < now && 'past', on && 'on', end - start < 72 && 'short'].filter(Boolean).join(' ')
          return (
            <Link
              key={s.id}
              className={cls}
              to={`/courses/${encodeURIComponent(s.courseCode)}`}
              style={{ ...place(start, end), ...paint(s.courseCode), ...share(i) }}
            >
              <AnyMark code={s.courseCode} color={on ? 'currentColor' : undefined} />
              <b>{s.kind === 'lab' ? `${s.courseCode} lab` : s.courseCode}</b>
              <small>
                {s.startTime}
                <span className="to"> to {s.endTime}</span>
                {s.room && <span className="rm">{s.room}</span>}
              </small>
            </Link>
          )
        })}
        {blocks.map((b, i) => {
          const { task } = b
          const cls = ['blk plan', isToday && b.end < now && 'past', drag?.task.id === task.id && 'lift'].filter(Boolean).join(' ')
          return (
            <div
              key={task.id}
              className={cls}
              data-plan={task.id}
              role="group"
              tabIndex={0}
              aria-label={`${task.title}, ${formatDayKey(day, 'EEE d')}, ${minutesToTime(b.start)} to ${minutesToTime(b.end)}`}
              aria-describedby="plan-keys"
              style={{ ...place(b.start, b.end), ...paint(task.courseCode), ...share(classes.length + i) }}
              onPointerDown={(e) => onGrab(e, b)}
              onKeyDown={(e) => onKey(e, b)}
            >
              <AnyMark code={task.courseCode} />
              <b>{task.title}</b>
              <small>
                {minutesToTime(b.start)}
                <span className="to"> to {minutesToTime(b.end)}</span>
              </small>
              <button type="button" aria-label={`Put ${task.title} back in the inbox`} onClick={() => onUnplan(b)}>
                <CloseIcon />
              </button>
              <i className="rz" aria-hidden="true" />
            </div>
          )
        })}
        {ghost && drag && (
          <div
            className={ghost.clash ? 'blk ghost no' : 'blk ghost'}
            style={{ ...paint(drag.task.courseCode), ...place(ghost.start, ghost.start + ghost.length) }}
          >
            <AnyMark code={drag.task.courseCode} />
            <b>{drag.task.title}</b>
            <small>{ghost.clash ? `${ghost.clash} is there` : `${minutesToTime(ghost.start)} to ${minutesToTime(ghost.start + ghost.length)}`}</small>
          </div>
        )}
        {/* Due times outside the grid (23:59 is common) sit on its edge. */}
        {due.map((task) => (
          <i key={task.id} className="flag" style={{ top: Math.min(Math.max(y(minutesOfDay(task.dueAt!)), 0), HEIGHT - 2), ...paint(task.courseCode) }} />
        ))}
        {line && <div className={isToday ? 'nowl me' : 'nowl'} style={{ top: y(now) }} />}
      </div>
    </div>
  )
}
