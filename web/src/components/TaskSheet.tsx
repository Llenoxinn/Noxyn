/**
 * The prototype's new-task dialog (newTask() and paintNew()), also used to edit a task. What the prototype's
 * dialog has no place for (another day, no date, type, priority, details) is behind "More".
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { keys, useCreateTask, useCreateTaskSeries, useDeleteTask, useDeleteTaskAndLater, useSemester, useSemesterCourses, useTasks, useUpdateTask } from '../api/hooks'
import { ApiError, api } from '../api/client'
import type { Priority, TaskInput, TaskItem, TaskScope, TaskType } from '../api/types'
import { courseToken } from '../design/themes'
import { readSeries } from '../features/settings/habits'
import { latestTask } from '../features/tasks/latestTask'
import { parseQuickAdd } from '../features/tasks/parseQuickAdd'
import { DAYS, dayWord, mentionedCourse, repeatDates, repeatMonths, weekFrom, words } from '../features/tasks/sheet'
import { fromManilaInputValue, manilaDateKey, toManilaInputValue } from '../lib/dates'
import { Sound } from '../lib/sound'
import { Beads } from '../nx/Beads'
import { Field } from '../nx/Field'
import { FoldButton } from '../nx/FoldButton'
import { CourseMark } from '../nx/Mark'
import { Segmented } from '../nx/Segmented'
import { TimeWheel } from '../nx/TimeWheel'
import { useToast } from './ui'
import './TaskSheet.css'

const TYPES: TaskType[] = ['assignment', 'exam', 'quiz', 'reading', 'project', 'other']
const capital = (s: string) => s[0].toUpperCase() + s.slice(1)
/** Closes after the dialog has faded out (noxyn.css). */
const FADE_MS = 250
/** Long enough for the fold button to throw its plane and show the tick. */
const SAVED_MS = 1100

/** Create or edit a task. The shell mounts <TaskSheet open onClose /> once; pass `task` to edit. */
export function TaskSheet({ open, onClose, task }: { open: boolean; onClose: () => void; task?: TaskItem }) {
  const ref = useRef<HTMLDialogElement>(null)
  /** A drag that starts inside and ends outside clicks the dialog too: only a press on the backdrop closes it. */
  const onBackdrop = useRef(false)
  /** What is in the sheet. It stays while the dialog fades out, and each opening starts fresh. */
  const [shown, setShown] = useState<{ task?: TaskItem; session: number } | null>(open ? { task, session: 0 } : null)
  const [was, setWas] = useState(open)
  if (was !== open) {
    setWas(open)
    if (open) setShown({ task, session: (shown?.session ?? 0) + 1 })
  }

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open) {
      // showModal is missing in jsdom.
      if (!dialog.open) {
        if (dialog.showModal) dialog.showModal()
        else dialog.setAttribute('open', '')
      }
      dialog.querySelector('input')?.focus()
    } else if (dialog.open) {
      if (dialog.close) dialog.close()
      else dialog.removeAttribute('open')
    }
  }, [open, shown?.session])

  // Only after a close (a timer on the first render would blank the first opening).
  useEffect(() => {
    if (open || !shown) return
    const timer = window.setTimeout(() => setShown(null), FADE_MS)
    return () => window.clearTimeout(timer)
  }, [open, shown])

  return (
    <dialog
      ref={ref}
      aria-label={shown?.task ? 'Edit task' : 'New task'}
      onClose={onClose}
      onPointerDown={(e) => {
        onBackdrop.current = e.target === e.currentTarget
      }}
      onClick={(e) => e.target === e.currentTarget && onBackdrop.current && onClose()}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }}
    >
      {shown && <TaskForm key={shown.session} task={shown.task} onDone={onClose} />}
    </dialog>
  )
}

function TaskForm({ task, onDone }: { task?: TaskItem; onDone: () => void }) {
  const courses = useSemesterCourses()
  const semester = useSemester()
  const create = useCreateTask()
  const createSeries = useCreateTaskSeries()
  const update = useUpdateTask()
  const removeOne = useDeleteTask()
  const removeLater = useDeleteTaskAndLater()
  const qc = useQueryClient()
  const { toast } = useToast()
  const input = useRef<HTMLInputElement>(null)
  const closing = useRef<number | undefined>(undefined)
  /** A delete is sent or done: the button stays under the pointer while the dialog fades. */
  const deleting = useRef(false)
  const [now] = useState(() => new Date())
  const week = useMemo(() => weekFrom(now), [now])

  const [text, setText] = useState(task?.title ?? '')
  // Each pick wins over what the title says; undefined means not picked.
  const [pickedCourse, setCourse] = useState<string>()
  const [pickedDay, setDay] = useState<string>()
  /** What the date field holds while it differs from the day, e.g. emptied: clearing it does not remove the date. */
  const [typedDay, setTypedDay] = useState<string>()
  const [pickedTime, setTime] = useState<string>()
  const [pickedType, setType] = useState<TaskType>()
  const [pickedPriority, setPriority] = useState<Priority>()
  const [details, setDetails] = useState(task?.details ?? '')
  const [rep, setRep] = useState<number[]>([])
  const [skip, setSkip] = useState<string[]>([])
  const [until, setUntil] = useState<string>()
  // Settings > habits can preselect the answer; the choice stays on the form.
  const [scope, setScope] = useState<TaskScope>(() => (readSeries() === 'later' ? 'later' : 'one'))
  const [more, setMore] = useState(false)
  const [nameless, setNameless] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => () => window.clearTimeout(closing.current), [])

  const list = Array.isArray(courses.data) ? courses.data : []
  const codes = list.map((c) => c.code)
  // A new task's title can say the course, day, hour and priority; an edited title is only a title.
  const parsed = task ? null : parseQuickAdd(text, now, codes)
  const mentioned = task ? undefined : mentionedCourse(text, codes)
  const due = task?.dueAt ? toManilaInputValue(task.dueAt) : ''
  const said = parsed?.dueAt ? toManilaInputValue(parsed.dueAt) : ''

  const title = task ? text.trim() : parsed!.title
  const course = pickedCourse ?? (task ? (task.courseCode ?? '') : (parsed!.courseCode ?? mentioned ?? ''))
  const type = pickedType ?? task?.type ?? 'assignment'
  const priority = pickedPriority ?? task?.priority ?? parsed?.priority ?? 'normal'
  // '' means no date. A new task is for tomorrow, 23:59, as the prototype opens it.
  const day = pickedDay ?? (task ? due.slice(0, 10) : said.slice(0, 10) || week[1].key)
  const time = pickedTime ?? ((task ? due : said).slice(11, 16) || '23:59')

  const end = until ?? semester.data?.endDate ?? ''
  const repeating = !task && rep.length > 0
  const dates = repeating && day && end ? repeatDates(day, rep, end) : []
  const kept = dates.filter((d) => !skip.includes(d))
  const needsEnd = repeating && semester.isSuccess && (!semester.data?.endDate || semester.data.endDate < day)
  const hint = !day ? 'no date' : repeating ? (end >= day ? `until ${words(end, 'EEE d MMM')}, at ${time}` : `weekly, at ${time}`) : `${dayWord(day, now)}, ${time}`
  const label = dates.length > 0 ? `Add ${kept.length} tasks` : 'Add task'
  const inSeries = Boolean(task?.seriesId)
  const pending = create.isPending || createSeries.isPending || update.isPending || removeOne.isPending || removeLater.isPending

  function tap() {
    Sound.play('tap')
    setError(null)
  }

  function needName() {
    setNameless(true)
    input.current?.focus()
    Sound.play('no')
  }

  function complain(message: string) {
    setError(message)
    Sound.play('no')
  }

  function taskInput(): TaskInput {
    const latest = task && latestTask(qc, task)
    const untouched = task && pickedDay === undefined && pickedTime === undefined
    return {
      title,
      details: details.trim() || null,
      courseCode: course || null,
      type,
      priority,
      dueAt: untouched ? task.dueAt : day ? fromManilaInputValue(`${day}T${time}`) : null,
      // The dialog has no fields for these; a PUT without them would clear them.
      plannedStartAt: latest?.plannedStartAt,
      estimateMinutes: latest?.estimateMinutes,
    }
  }

  const reason = (e: unknown) => (e instanceof ApiError ? (Object.values(e.fieldErrors)[0] ?? e.message) : 'Could not save. Is the API running?')

  /** The edit's save, run by the fold button: throwing shows its "That didn't save". */
  async function save() {
    setError(null)
    try {
      await update.mutateAsync({ id: task!.id, input: taskInput(), scope: inSeries ? scope : 'one' })
    } catch (e) {
      setError(reason(e))
      throw e
    }
    closing.current = window.setTimeout(onDone, SAVED_MS)
  }

  async function add() {
    if (pending) return
    if (!title) return needName()
    if (repeating && !day) return complain('Set a due date and time for the first one.')
    if (repeating && end < day) return complain('Choose when the series ends.')
    if (repeating && dates.length > 0 && kept.length === 0) return complain('Every date is skipped.')
    try {
      if (!repeating) {
        await create.mutateAsync(taskInput())
        toast({ message: 'Added' })
      } else {
        const { title, details, courseCode, type, priority } = taskInput()
        const made = await createSeries.mutateAsync({
          title,
          details,
          courseCode,
          type,
          priority,
          days: rep.map((d) => (d + 1) % 7).sort((a, b) => a - b),
          time,
          startDate: day,
          endDate: end,
          excludeDates: dates.filter((d) => skip.includes(d)),
        })
        toast({ message: made.length > 1 ? `Added ${made.length} tasks` : 'Added' })
      }
      Sound.play('done')
      onDone()
    } catch (e) {
      complain(reason(e))
    }
  }

  async function onDelete() {
    if (!task || pending || deleting.current) return
    deleting.current = true
    try {
      const ids = scope === 'later' ? (await removeLater.mutateAsync(task.id)).ids : (await removeOne.mutateAsync(task.id), [task.id])
      toast({
        message: ids.length === 1 ? `Deleted "${task.title}"` : `Deleted ${ids.length} tasks`,
        action: {
          label: 'Undo',
          // Calls the API directly: the sheet is closed by the time Undo is pressed.
          onClick: () => {
            Promise.all(ids.map((id) => api(`/tasks/${id}/restore`, { method: 'POST' })))
              .catch(() => toast({ tone: 'danger', message: 'Could not undo. Try again.' }))
              .finally(() => qc.invalidateQueries({ queryKey: keys.tasks }))
          },
        },
      })
      onDone()
    } catch {
      deleting.current = false
      complain('Could not delete. Is the API running?')
    }
  }

  function onTitleKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    if (!task) void add()
    else if (!title) needName()
    else e.currentTarget.form?.querySelector<HTMLButtonElement>('.fold')?.click()
  }

  const toggleRep = (d: number) => {
    setRep(rep.includes(d) ? rep.filter((x) => x !== d) : [...rep, d])
    setSkip([])
    tap()
  }
  const pickDay = (key: string) => {
    setDay(key)
    setTypedDay(undefined)
    setSkip([])
    tap()
  }

  return (
    <form id="nt" noValidate onSubmit={(e) => e.preventDefault()}>
      <header className="sec">
        <h2>{task ? 'edit-task/' : 'new-task/'}</h2>
        <span />
        <button type="button" className="ib" aria-label="Close" onClick={onDone}>
          <svg className="lu" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </header>
      <input
        ref={input}
        className="bigin"
        placeholder={nameless ? 'It needs a name first.' : 'What needs doing?'}
        autoComplete="off"
        aria-label="Title"
        aria-invalid={nameless || undefined}
        maxLength={200}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setNameless(false)
          setError(null)
        }}
        onKeyDown={onTitleKey}
      />
      {nameless && (
        <span className="sr-only" role="alert">
          It needs a name first.
        </span>
      )}

      <div className="pick" role="group" aria-label="Course">
        {list.map((c) => {
          const id = courseToken(c.code) ?? 'text'
          return (
            <button
              key={c.code}
              type="button"
              aria-pressed={course === c.code}
              aria-label={c.code}
              style={{ '--c': `var(--${id})`, '--onc': `var(--on-${id})` } as CSSProperties}
              onClick={() => {
                // Pressing the chosen course again leaves the task without one.
                setCourse(course === c.code ? '' : c.code)
                tap()
              }}
            >
              <CourseMark code={c.code} />
              <small>{c.code}</small>
            </button>
          )
        })}
      </div>

      <div className="when">
        <div>
          <h4>Day</h4>
          <div className="days" role="group" aria-label="Day">
            {week.map((d) => (
              <button key={d.key} type="button" aria-pressed={day === d.key} aria-label={`${d.name} ${d.num}`} onClick={() => pickDay(d.key)}>
                <small>{d.name}</small>
                <b>{d.num}</b>
              </button>
            ))}
          </div>
          {!task && (
            <>
              <h4>Repeat</h4>
              <div className="days rep" role="group" aria-label="Repeat">
                {DAYS.map((name, i) => (
                  <button key={name} type="button" aria-pressed={rep.includes(i)} aria-label={`Every ${name}`} onClick={() => toggleRep(i)}>
                    {name[0]}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <div>
          <h4>Time</h4>
          <TimeWheel value={time} step={1} onChange={setTime} />
        </div>
      </div>

      <div>
        {repeating && end !== '' && <Repeats dates={dates} rep={rep} skip={skip} onSkip={(d) => {
          Sound.play(skip.includes(d) ? 'tap' : 'undo')
          setSkip(skip.includes(d) ? skip.filter((x) => x !== d) : [...skip, d])
        }} />}
        {needsEnd && (
          <Field
            label="Until"
            type="date"
            value={end}
            onChange={(e) => {
              setUntil(e.target.value)
              setError(null)
            }}
          />
        )}
        {inSeries && <Scope task={task!} scope={scope} onScope={(v) => {
          setScope(v)
          tap()
        }} />}
      </div>

      {more && (
        <div className="ntmore">
          <Field
            label="Another day"
            type="date"
            value={typedDay ?? day}
            onChange={(e) => {
              setTypedDay(e.target.value)
              setError(null)
              if (!e.target.value) return
              setDay(e.target.value)
              setSkip([])
            }}
            onBlur={() => setTypedDay(undefined)}
          />
          <button type="button" className="lnk" aria-pressed={day === ''} onClick={() => pickDay('')}>
            No date
          </button>
          {repeating && (
            <>
              <div className="ntpresets">
                <button type="button" className="lnk" onClick={() => setRep([0, 1, 2, 3, 4, 5, 6])}>
                  Every day
                </button>
                <button type="button" className="lnk" onClick={() => setRep([0, 1, 2, 3, 4])}>
                  Weekdays
                </button>
              </div>
              {!needsEnd && <Field label="Until" type="date" value={end} onChange={(e) => setUntil(e.target.value)} />}
            </>
          )}
          <div className="fld">
            Type
            <Segmented label="Type" wrap value={type} onChange={setType} options={TYPES.map((t) => ({ value: t, label: capital(t) }))} />
          </div>
          <div className="fld">
            Priority
            <Segmented label="Priority" value={priority} onChange={setPriority} options={(['low', 'normal', 'high'] as const).map((p) => ({ value: p, label: capital(p) }))} />
          </div>
          <label className="fld">
            Details
            <textarea className="inp" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} />
          </label>
        </div>
      )}

      <footer className="acts">
        {!task ? (
          <button type="button" className="btn pri" disabled={pending} onClick={() => void add()}>
            {label}
          </button>
        ) : title ? (
          <FoldButton label="Save" run={save} />
        ) : (
          <button type="button" className="btn pri" onClick={needName}>
            Save
          </button>
        )}
        {inSeries && (
          <button type="button" className="btn dang sm" onClick={() => void onDelete()} disabled={pending}>
            {scope === 'later' ? 'Delete this and later' : 'Delete this task'}
          </button>
        )}
        {error ? (
          <small className="ntbad" role="alert">
            {error}
          </small>
        ) : (
          <small className="mut">{hint}</small>
        )}
        <button type="button" className="lnk ntless" aria-expanded={more} onClick={() => setMore((v) => !v)}>
          More
        </button>
      </footer>
    </form>
  )
}

/** The prototype's grid of dates: tap one to skip it. */
function Repeats({ dates, rep, skip, onSkip }: { dates: string[]; rep: number[]; skip: string[]; onSkip: (date: string) => void }) {
  const { months, rows } = repeatMonths(dates, rep)
  const columns = `34px ${months.map((m) => `${m.weight}fr`).join(' ')}`
  return (
    <div className="reps">
      <p>
        <b>{dates.filter((d) => !skip.includes(d)).length} dates.</b> Tap one to skip it.
      </p>
      <div className="repgrid" style={{ '--cols': columns } as CSSProperties}>
        <span />
        {months.map((m) => (
          <small key={m.key}>{m.name}</small>
        ))}
        {rows.map((row) => [
          <b key={row.day}>{DAYS[row.day]}</b>,
          ...row.cells.map((cell, i) => (
            <span key={`${row.day}-${months[i].key}`}>
              {cell.map((d) => (
                <button key={d} type="button" aria-pressed={!skip.includes(d)} aria-label={`${DAYS[row.day]} ${words(d, 'd MMM')}`} onClick={() => onSkip(d)}>
                  {Number(d.slice(8))}
                </button>
              ))}
            </span>
          )),
        ])}
      </div>
    </div>
  )
}

/** Which occurrences a change or delete is for. */
function Scope({ task, scope, onScope }: { task: TaskItem; scope: TaskScope; onScope: (scope: TaskScope) => void }) {
  const tasks = useTasks({ status: 'all' })
  const later = (Array.isArray(tasks.data) ? tasks.data : []).filter(
    (t) => t.seriesId === task.seriesId && t.completedAt === null && (t.dueAt ?? '') >= (task.dueAt ?? ''),
  ).length
  return (
    <Beads
      label="Change"
      value={scope}
      onChange={onScope}
      options={[
        { value: 'one', label: 'Only this one', sub: task.dueAt ? words(manilaDateKey(task.dueAt), 'EEE d MMM') : undefined },
        { value: 'later', label: 'This one and later', sub: later > 0 ? `${later} task${later === 1 ? '' : 's'}` : undefined },
      ]}
    />
  )
}
