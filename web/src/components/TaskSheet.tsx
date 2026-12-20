import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { keys, useCourses, useCreateTask, useCreateTaskSeries, useDeleteTask, useDeleteTaskAndLater, useUpdateTask } from '../api/hooks'
import { ApiError, api } from '../api/client'
import type { Priority, TaskInput, TaskItem, TaskScope, TaskType } from '../api/types'
import { Badge, Button, Checkbox, CourseDot, Input, SegmentedControl, Select, Sheet, Textarea, useToast } from './ui'
import { formatDue } from '../features/tasks/due'
import { parseQuickAdd } from '../features/tasks/parseQuickAdd'
import { fromManilaInputValue, toManilaInputValue } from '../lib/dates'
import '../features/tasks/tasks.css'

const TYPES: TaskType[] = ['assignment', 'exam', 'quiz', 'reading', 'project', 'other']
const FORM_ID = 'task-form'
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const SCOPES: { value: TaskScope; label: string }[] = [
  { value: 'one', label: 'This task' },
  { value: 'later', label: 'This and later' },
]

/** Weekday (0 = Sunday) of a Manila "yyyy-MM-ddTHH:mm" value. */
function weekdayOf(local: string): number {
  const [y, m, d] = local.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** Create (quick-add) or edit a task. The shell mounts <TaskSheet open onClose /> once; pass `task` to edit. */
export function TaskSheet({ open, onClose, task }: { open: boolean; onClose: () => void; task?: TaskItem }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={task ? 'Edit task' : 'New task'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form={FORM_ID}>{task ? 'Save' : 'Add task'}</Button>
        </>
      }
    >
      <TaskForm key={task?.id ?? 'new'} task={task} onDone={onClose} />
    </Sheet>
  )
}

interface Overrides {
  courseCode?: string
  type?: TaskType
  priority?: Priority
  dueLocal?: string
  details?: string
}

function TaskForm({ task, onDone }: { task?: TaskItem; onDone: () => void }) {
  const courses = useCourses()
  const create = useCreateTask()
  const createSeries = useCreateTaskSeries()
  const update = useUpdateTask()
  const removeOne = useDeleteTask()
  const removeLater = useDeleteTaskAndLater()
  const qc = useQueryClient()
  const { toast } = useToast()
  const [quick, setQuick] = useState(task?.title ?? '')
  const [more, setMore] = useState(Boolean(task))
  const [ov, setOv] = useState<Overrides>({})
  const [error, setError] = useState<string | null>(null)
  const [repeat, setRepeat] = useState(false)
  // null until the owner picks days; until then the due date's weekday is used.
  const [pickedDays, setPickedDays] = useState<number[] | null>(null)
  const [until, setUntil] = useState('')
  const [repeatError, setRepeatError] = useState<string | null>(null)
  const [scope, setScope] = useState<TaskScope>('one')
  const inSeries = Boolean(task?.seriesId)
  const [now] = useState(() => new Date())

  const codes = useMemo(() => courses.data?.map((c) => c.code) ?? [], [courses.data])
  // Edit mode keeps the text as the title; create mode reads tags and dates out of it.
  const parsed = useMemo(
    () => (task ? null : parseQuickAdd(quick, now, codes)),
    [task, quick, now, codes],
  )

  const title = task ? quick.trim() : parsed!.title
  const courseCode = ov.courseCode ?? (task ? (task.courseCode ?? '') : (parsed!.courseCode ?? ''))
  const priority: Priority = ov.priority ?? (task ? task.priority : (parsed!.priority ?? 'normal'))
  const type: TaskType = ov.type ?? task?.type ?? 'assignment'
  const dueLocal =
    ov.dueLocal ??
    (task ? (task.dueAt ? toManilaInputValue(task.dueAt) : '') : parsed!.dueAt ? toManilaInputValue(parsed!.dueAt) : '')
  const details = ov.details ?? task?.details ?? ''
  const days = pickedDays ?? (dueLocal ? [weekdayOf(dueLocal)] : [])
  const pending = create.isPending || createSeries.isPending || update.isPending || removeOne.isPending || removeLater.isPending

  function toggleDay(day: number) {
    setPickedDays(days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b))
    setRepeatError(null)
  }

  async function onDelete() {
    if (!task || pending) return
    try {
      const ids = scope === 'later' ? (await removeLater.mutateAsync(task.id)).ids : (await removeOne.mutateAsync(task.id), [task.id])
      toast({
        message: ids.length === 1 ? `Deleted "${task.title}"` : `Deleted ${ids.length} tasks`,
        action: {
          label: 'Undo',
          // Calls the API directly: the sheet is closed by the time Undo is pressed.
          onClick: () => {
            Promise.all(ids.map((id) => api(`/tasks/${id}/restore`, { method: 'POST' }))).finally(() =>
              qc.invalidateQueries({ queryKey: keys.tasks }),
            )
          },
        },
      })
      onDone()
    } catch {
      setError('Could not delete. Is the API running?')
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    if (!title) {
      setError('Give the task a title.')
      return
    }
    if (repeat) {
      if (!dueLocal) return setRepeatError('Set a due date and time for the first one.')
      if (!until) return setRepeatError('Choose when the series ends.')
      if (days.length === 0) return setRepeatError('Choose at least one day.')
    }
    const input: TaskInput = {
      title,
      details: details.trim() || null,
      courseCode: courseCode || null,
      type,
      priority,
      dueAt: dueLocal ? fromManilaInputValue(dueLocal) : null,
    }
    try {
      if (task) await update.mutateAsync({ id: task.id, input, scope: inSeries ? scope : 'one' })
      else if (repeat) {
        const made = await createSeries.mutateAsync({
          ...input,
          days,
          time: dueLocal.slice(11, 16),
          startDate: dueLocal.slice(0, 10),
          endDate: until,
        })
        toast({ message: `Added ${made.length} "${title}" tasks` })
        return onDone()
      } else await create.mutateAsync(input)
      toast({ message: task ? 'Task saved' : `Added "${title}"` })
      onDone()
    } catch (e) {
      const message = e instanceof ApiError ? Object.values(e.fieldErrors)[0] ?? e.message : 'Could not save. Is the API running?'
      if (repeat) setRepeatError(message)
      else setError(message)
    }
  }

  return (
    <form id={FORM_ID} className="task-form" onSubmit={onSubmit} noValidate>
      <Input
        label={task ? 'Title' : 'What needs doing?'}
        hint={task ? undefined : 'Try: DFA set fri 5pm #cmsc141 !high'}
        value={quick}
        maxLength={200}
        error={error}
        autoComplete="off"
        onChange={(e) => {
          setQuick(e.target.value)
          setError(null)
        }}
      />

      {!task && (
        <div className="task-form__chips" aria-live="polite">
          {courseCode && <Badge><CourseDot code={courseCode} /> {courseCode}</Badge>}
          {dueLocal && <Badge tone="accent">{formatDue(fromManilaInputValue(dueLocal))}</Badge>}
          {priority !== 'normal' && <Badge tone={priority === 'high' ? 'warning' : 'neutral'}>{priority} priority</Badge>}
        </div>
      )}

      {!task && (
        <button type="button" className="task-form__more" aria-expanded={more} onClick={() => setMore((v) => !v)}>
          <ChevronDown size={14} aria-hidden="true" /> More options
        </button>
      )}

      {more && (
        <div className="task-form__grid">
          <Select label="Course" value={courseCode} onChange={(e) => setOv({ ...ov, courseCode: e.target.value })}>
            <option value="">No course</option>
            {courses.data?.map((c) => (
              <option key={c.code} value={c.code}>{c.code}</option>
            ))}
          </Select>
          <Select label="Type" value={type} onChange={(e) => setOv({ ...ov, type: e.target.value as TaskType })}>
            {TYPES.map((t) => (
              <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>
            ))}
          </Select>
          <Select label="Priority" value={priority} onChange={(e) => setOv({ ...ov, priority: e.target.value as Priority })}>
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
          </Select>
          <Input
            label="Due (Manila time)"
            type="datetime-local"
            value={dueLocal}
            onChange={(e) => setOv({ ...ov, dueLocal: e.target.value })}
          />
          <div className="task-form__wide">
            <Textarea label="Details" value={details} onChange={(e) => setOv({ ...ov, details: e.target.value })} />
          </div>
          {!task && (
            <div className="task-form__wide task-form__repeat">
              <Checkbox
                label="Repeat weekly"
                checked={repeat}
                onChange={(e) => {
                  setRepeat(e.target.checked)
                  setRepeatError(null)
                }}
              />
              {repeat && (
                <>
                  <fieldset className="task-form__days">
                    <legend>Repeat on</legend>
                    {WEEKDAYS.map((name, day) => (
                      <Checkbox key={name} label={name} checked={days.includes(day)} onChange={() => toggleDay(day)} />
                    ))}
                  </fieldset>
                  <Input
                    label="Until"
                    type="date"
                    hint="The first one is on the due date above."
                    value={until}
                    onChange={(e) => {
                      setUntil(e.target.value)
                      setRepeatError(null)
                    }}
                  />
                  {repeatError && <p className="task-form__error" role="alert">{repeatError}</p>}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {inSeries && (
        <div className="task-form__series">
          <SegmentedControl label="Change" options={SCOPES} value={scope} onChange={setScope} />
          <Button variant="danger" onClick={onDelete} disabled={pending}>
            {scope === 'later' ? 'Delete this and later' : 'Delete this task'}
          </Button>
        </div>
      )}
    </form>
  )
}
