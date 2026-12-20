import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { useSemesterCourses, useCreateTask, useUpdateTask } from '../api/hooks'
import { ApiError } from '../api/client'
import type { Priority, TaskInput, TaskItem, TaskType } from '../api/types'
import { Badge, Button, CourseDot, Input, Select, Sheet, Textarea, useToast } from './ui'
import { formatDue } from '../features/tasks/due'
import { parseQuickAdd } from '../features/tasks/parseQuickAdd'
import { fromManilaInputValue, toManilaInputValue } from '../lib/dates'
import '../features/tasks/tasks.css'

const TYPES: TaskType[] = ['assignment', 'exam', 'quiz', 'reading', 'project', 'other']
const FORM_ID = 'task-form'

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
  const courses = useSemesterCourses()
  const create = useCreateTask()
  const update = useUpdateTask()
  const { toast } = useToast()
  const [quick, setQuick] = useState(task?.title ?? '')
  const [more, setMore] = useState(Boolean(task))
  const [ov, setOv] = useState<Overrides>({})
  const [error, setError] = useState<string | null>(null)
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
  const pending = create.isPending || update.isPending

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    if (!title) {
      setError('Give the task a title.')
      return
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
      if (task) await update.mutateAsync({ id: task.id, input })
      else await create.mutateAsync(input)
      toast({ message: task ? 'Task saved' : `Added "${title}"` })
      onDone()
    } catch (e) {
      setError(e instanceof ApiError ? Object.values(e.fieldErrors)[0] ?? e.message : 'Could not save. Is the API running?')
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
        </div>
      )}
    </form>
  )
}
