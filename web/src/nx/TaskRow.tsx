import { useRef } from 'react'
import { Link } from 'react-router'
import { calm } from '../lib/calm'
import { formatManila } from '../lib/dates'
import { Sound } from '../lib/sound'
import { daysFrom } from '../lib/tags'
import { UndoButton } from './Button'
import { DotsIcon } from './icons'
import { CourseMark } from './Mark'
import { Tag } from './Tag'
import { FUSE_MS, useFuse } from './useFuse'

export interface RowTask {
  id: number
  title: string
  courseCode: string | null
  /** The word after the course: "problem set", "project"... */
  kind: string
  dueAt: string | null
  completedAt: string | null
}

interface TaskRowProps {
  task: RowTask
  now: Date
  /** The actions are showing. The list keeps this, so only one row is open at a time. */
  open: boolean
  onMore: (open: boolean) => void
  /** Called once the 5 s fuse has burned out. */
  onDone: () => void
  onFocus: () => void
  onLater: (days: number) => void
  onEdit: () => void
  onDelete: () => void
}

const sub = (task: RowTask, last: string) => [task.courseCode, last].filter(Boolean).join(', ')

/** The prototype's row(): tick, course mark, title, tag and the dots that open the actions inside the row. */
export function TaskRow({ task, now, open, onMore, onDone, onFocus, onLater, onEdit, onDelete }: TaskRowProps) {
  const li = useRef<HTMLLIElement>(null)
  const box = useRef<HTMLButtonElement>(null)
  // Set while the row closes up after the fuse: the task is done by then, so the box no longer answers.
  const closing = useRef(false)
  // Deleted: a row already closing up must not be marked done as well.
  const dropped = useRef(false)

  // When the fuse is out the row closes up, then the task is done.
  const { lit, light, snuff } = useFuse(
    li,
    () => {
      const el = li.current
      if (!el || !el.isConnected || calm() || typeof el.animate !== 'function') return void (dropped.current || onDone())
      closing.current = true
      const close = el.animate(
        [
          { height: `${el.offsetHeight}px`, opacity: 1 },
          { height: 0, opacity: 0, paddingBlock: 0 },
        ],
        { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' },
      )
      const finish = () => {
        closing.current = false
        if (!dropped.current) onDone()
      }
      close.onfinish = finish
      close.oncancel = finish
    },
    FUSE_MS,
  )

  function takeBack() {
    snuff()
    Sound.play('undo')
    box.current?.focus({ preventScroll: true })
  }

  function tick() {
    if (closing.current) return
    if (lit) return takeBack()
    dropped.current = false
    light()
    Sound.play('done')
  }

  function drop() {
    // The tick still burning has nothing left to mark.
    dropped.current = true
    snuff()
    onDelete()
  }

  const ahead = task.dueAt !== null && daysFrom(task.dueAt, now) >= 1

  return (
    <li ref={li} className={['task', open && 'open', lit && 'isdone'].filter(Boolean).join(' ')} data-id={task.id}>
      <button ref={box} type="button" className="box" aria-label={`Mark ${task.title} done`} onClick={tick} />
      {task.courseCode ? (
        <Link className="mk" to={`/courses/${encodeURIComponent(task.courseCode)}`} aria-label={task.courseCode}>
          <CourseMark code={task.courseCode} />
        </Link>
      ) : (
        <span className="mk" />
      )}
      <div>
        <b>{task.title}</b>
        <small>{sub(task, task.kind)}</small>
      </div>
      <Tag task={task} now={now} />
      <button
        type="button"
        className="dots"
        aria-expanded={open}
        aria-label={`More for ${task.title}`}
        onClick={() => {
          onMore(!open)
          Sound.play('tap')
        }}
      >
        <DotsIcon />
      </button>
      <div className="rowacts">
        <button type="button" onClick={onFocus}>
          Focus on it
        </button>
        <button type="button" onClick={() => onLater(1)}>
          {ahead ? 'A day later' : 'Tomorrow'}
        </button>
        <button type="button" onClick={() => onLater(7)}>
          Next week
        </button>
        <button type="button" onClick={onEdit}>
          Edit
        </button>
        <button type="button" className="del" onClick={drop}>
          Delete
        </button>
      </div>
      {lit && <UndoButton onClick={takeBack} />}
    </li>
  )
}

/** The prototype's doneRow(): a finished task, with its Undo. */
export function DoneRow({ task, onUndo, when = 'HH:mm' }: { task: RowTask; onUndo: () => void; /** How the time it was finished is written. */ when?: string }) {
  return (
    <li className="task isdone was" data-id={task.id}>
      <span className="box on" aria-hidden="true" />
      <span className="mk">
        <CourseMark code={task.courseCode} />
      </span>
      <div>
        <b>{task.title}</b>
        <small>{sub(task, task.completedAt ? formatManila(task.completedAt, when) : 'just now')}</small>
      </div>
      <UndoButton
        aria-label={`Undo ${task.title}`}
        onClick={() => {
          Sound.play('undo')
          onUndo()
        }}
      />
    </li>
  )
}
