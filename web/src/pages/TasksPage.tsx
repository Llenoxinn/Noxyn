import { useEffect, useMemo, useState } from 'react'
import { CheckSquare, Pencil, Plus, Trash2 } from 'lucide-react'
import { useSemesterCourses, useDeleteTask, useTasks } from '../api/hooks'
import type { TaskItem, TaskType } from '../api/types'
import { PageHeader } from '../components/PageHeader'
import { TaskSheet } from '../components/TaskSheet'
import { Button, Dialog, EmptyState, IconButton, SegmentedControl, Select, Spinner, useToast } from '../components/ui'
import { TaskSection } from '../features/tasks/TaskSection'
import { useTaskActions } from '../features/tasks/useTaskActions'
import { groupTasksByDue } from '../lib/dates'
import '../features/tasks/tasks.css'

type Status = 'open' | 'done' | 'all'
const TYPES: TaskType[] = ['assignment', 'exam', 'quiz', 'reading', 'project', 'other']
const NO_CAP = Number.MAX_SAFE_INTEGER

export function TasksPage() {
  const [status, setStatus] = useState<Status>('open')
  const [courseCode, setCourseCode] = useState('')
  const [type, setType] = useState('')
  const [editing, setEditing] = useState<TaskItem | undefined>()
  const [deleting, setDeleting] = useState<TaskItem | undefined>()
  const [creating, setCreating] = useState(false)

  const courses = useSemesterCourses()
  const tasks = useTasks({ status, courseCode: courseCode || undefined })
  const remove = useDeleteTask()
  const actions = useTaskActions()
  const { toast } = useToast()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  const filtered = useMemo(() => (tasks.data ?? []).filter((t) => !type || t.type === type), [tasks.data, type])
  const openGroups = useMemo(
    () => groupTasksByDue(filtered.filter((t) => t.completedAt === null), now),
    [filtered, now],
  )
  const done = useMemo(
    () =>
      filtered
        .filter((t) => t.completedAt !== null)
        .sort((a, b) => Date.parse(b.completedAt as string) - Date.parse(a.completedAt as string)),
    [filtered],
  )

  const rowActions = (t: TaskItem) => (
    <>
      <IconButton label={`Edit ${t.title}`} icon={<Pencil size={16} />} size="sm" onClick={() => setEditing(t)} />
      <IconButton label={`Delete ${t.title}`} icon={<Trash2 size={16} />} size="sm" onClick={() => setDeleting(t)} />
    </>
  )
  const common = { now, onToggle: actions.setDone, onEdit: setEditing, rowActions, cap: NO_CAP }

  async function confirmDelete() {
    if (!deleting) return
    const t = deleting
    try {
      await remove.mutateAsync(t.id)
      setDeleting(undefined)
      toast({ message: `Deleted "${t.title}"` })
    } catch {
      toast({ message: 'Could not delete the task', tone: 'danger' })
    }
  }

  const showOpen = status !== 'done'
  const showDone = status !== 'open'
  const nothing = filtered.length === 0

  return (
    <>
      <PageHeader
        title="Tasks"
        actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setCreating(true)}>New task</Button>}
      />

      <div className="task-filters">
        <SegmentedControl
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'open', label: 'Open' },
            { value: 'done', label: 'Done' },
            { value: 'all', label: 'All' },
          ]}
        />
        <Select label="Course" value={courseCode} onChange={(e) => setCourseCode(e.target.value)}>
          <option value="">All courses</option>
          {courses.data?.map((c) => (
            <option key={c.code} value={c.code}>{c.code}</option>
          ))}
        </Select>
        <Select label="Type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option>
          {TYPES.map((t) => (
            <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>
          ))}
        </Select>
      </div>

      {tasks.isPending ? (
        <div className="today-loading"><Spinner label="Loading tasks" /></div>
      ) : tasks.isError ? (
        <EmptyState title="Could not load tasks" description="Check that the local API is running, then reload." />
      ) : nothing ? (
        <EmptyState
          icon={<CheckSquare size={22} />}
          title={courseCode || type || status !== 'open' ? 'No tasks match' : 'No tasks yet'}
          description={courseCode || type || status !== 'open' ? 'Try a different filter.' : 'Add your first task to see it here.'}
          action={<Button variant="primary" onClick={() => setCreating(true)}>New task</Button>}
        />
      ) : (
        <>
          {showOpen &&
            openGroups
              .filter((g) => g.tasks.length > 0)
              .map((g) => <TaskSection key={g.key} title={g.label} tasks={g.tasks} empty="" {...common} />)}
          {showDone && done.length > 0 && <TaskSection title="Completed" tasks={done} empty="" {...common} />}
        </>
      )}

      <TaskSheet open={creating} onClose={() => setCreating(false)} />
      <TaskSheet open={editing !== undefined} onClose={() => setEditing(undefined)} task={editing} />
      <Dialog
        open={deleting !== undefined}
        onClose={() => setDeleting(undefined)}
        title="Delete this task?"
        description={deleting ? `"${deleting.title}" will be removed for good.` : undefined}
        footer={
          <>
            <Button variant="ghost" data-autofocus onClick={() => setDeleting(undefined)}>Cancel</Button>
            <Button variant="danger" loading={remove.isPending} onClick={confirmDelete}>Delete</Button>
          </>
        }
      >
        <></>
      </Dialog>
    </>
  )
}
