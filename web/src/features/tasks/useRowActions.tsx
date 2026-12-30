/** The prototype's row actions (tick, later, delete, undo), on real tasks. One row is open at a time. */
import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { ApiError } from '../../api/client'
import { keys, useCompleteTask, useDeleteTask, useRestoreTask, useUpdateTask } from '../../api/hooks'
import type { TaskItem } from '../../api/types'
import { useToast } from '../../components/ui'
import { Sound } from '../../lib/sound'
import { dayLabel, daysFrom } from '../../lib/tags'
import { CourseMark } from '../../nx/Mark'
import { laterDue } from './groups'
import { latestTask } from './latestTask'
import { taskToInput } from './useTaskActions'

/** The keyboard was on a row that is about to leave: hand it to a neighbour, or the page. */
function leaveRow() {
  const li = document.activeElement?.closest('li.task')
  if (!li) return
  const next = (li.nextElementSibling ?? li.previousElementSibling)?.querySelector<HTMLElement>('button.box, .undo')
  ;(next ?? document.querySelector<HTMLElement>('#main'))?.focus({ preventScroll: true })
}

export function useRowActions(now: Date) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const complete = useCompleteTask()
  const update = useUpdateTask()
  const remove = useDeleteTask()
  const restore = useRestoreTask()
  const { toast } = useToast()
  const [openId, setOpenId] = useState<number | null>(null)
  const [editing, setEditing] = useState<TaskItem | undefined>()

  // Tasks with a delete or a "later" on its way: a second press would act on what is already done.
  const deleting = useRef(new Set<number>())
  const moving = useRef(new Set<number>())

  /** Shows the change at once; the refetch after the request confirms it. */
  const patch = (id: number, change: Partial<TaskItem>) =>
    qc.setQueriesData<TaskItem[]>({ queryKey: keys.tasks }, (list) => list?.map((t) => (t.id === id ? { ...t, ...change } : t)))

  function failed(again: () => void) {
    void qc.invalidateQueries({ queryKey: keys.tasks })
    toast({ message: 'That did not save', tone: 'danger', action: { label: 'Try again', onClick: again } })
  }

  function setDone(task: TaskItem, completed: boolean) {
    leaveRow()
    patch(task.id, { completedAt: completed ? new Date().toISOString() : null })
    complete.mutate(
      { id: task.id, completed },
      {
        // Deleted while its tick was burning: there is nothing left to mark, and nothing went wrong.
        onError: (e) => (e instanceof ApiError && e.status === 404 ? void qc.invalidateQueries({ queryKey: keys.tasks }) : failed(() => setDone(task, completed))),
      },
    )
  }

  function move(task: TaskItem, dueAt: string | null, said?: () => void): Promise<void> {
    const latest = latestTask(qc, task)
    patch(task.id, { dueAt })
    // mutateAsync: a second row moved meanwhile must not swallow this one's slip.
    return update.mutateAsync({ id: task.id, input: taskToInput(latest, dueAt) }).then(
      () => said?.(),
      () => failed(() => void move(task, dueAt, said)),
    )
  }

  function later(task: TaskItem, days: number) {
    if (moving.current.has(task.id)) return
    moving.current.add(task.id)
    const before = latestTask(qc, task).dueAt
    const dueAt = laterDue(before, days, now)
    Sound.play('done')
    void move(task, dueAt, () =>
      toast({
        message: `Moved to ${dayLabel(daysFrom(dueAt, now), now)}`,
        sub: task.title,
        mark: <CourseMark code={task.courseCode} />,
        action: { label: 'Undo', onClick: () => void move(task, before) },
      }),
    ).finally(() => moving.current.delete(task.id))
    // The row may move to another list: keep the keyboard on it.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) document.querySelector<HTMLElement>(`li.task[data-id="${task.id}"] .dots`)?.focus({ preventScroll: true })
    })
  }

  function del(task: TaskItem) {
    if (deleting.current.has(task.id)) return
    deleting.current.add(task.id)
    leaveRow()
    const undo = () => {
      deleting.current.delete(task.id)
      restore.mutate(task.id, { onError: () => toast({ message: 'Could not undo. Try again.', tone: 'danger' }) })
    }
    remove.mutateAsync(task.id).then(
      () => toast({ message: 'Deleted', sub: task.title, mark: <CourseMark code={task.courseCode} />, action: { label: 'Undo', onClick: undo } }),
      () => {
        deleting.current.delete(task.id)
        failed(() => del(task))
      },
    )
  }

  const focusOn = (task: TaskItem) => navigate(`/focus?task=${task.id}`)

  return { openId, setOpenId, editing, setEditing, setDone, later, del, focusOn }
}

export type RowActions = ReturnType<typeof useRowActions>
