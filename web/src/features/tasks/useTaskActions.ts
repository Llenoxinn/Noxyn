import { useQueryClient } from '@tanstack/react-query'
import { useCompleteTask, useDeleteTask, useRestoreTask, useUpdateTask } from '../../api/hooks'
import type { TaskInput, TaskItem } from '../../api/types'
import { useToast } from '../../components/ui'
import { latestTask } from './latestTask'

export function taskToInput(task: TaskItem, dueAt: string | null = task.dueAt): TaskInput {
  return {
    title: task.title,
    details: task.details,
    courseCode: task.courseCode,
    type: task.type,
    priority: task.priority,
    dueAt,
    plannedStartAt: task.plannedStartAt,
    estimateMinutes: task.estimateMinutes,
  }
}

/**
 * Complete / reschedule / drop with an Undo toast each. Shared by Today and Tasks.
 * Each one works from the newest cached task, and Undo puts back only the field it changed.
 */
export function useTaskActions() {
  const qc = useQueryClient()
  const complete = useCompleteTask()
  const update = useUpdateTask()
  const remove = useDeleteTask()
  const restore = useRestoreTask()
  const { toast } = useToast()

  function setDone(task: TaskItem, completed: boolean) {
    complete.mutate(
      { id: task.id, completed },
      {
        onSuccess: () => {
          if (!completed) return
          toast({
            message: `Completed "${task.title}"`,
            action: { label: 'Undo', onClick: () => complete.mutate({ id: task.id, completed: false }) },
          })
        },
      },
    )
  }

  async function reschedule(tasks: TaskItem[], dueAt: string, label: string) {
    const before = tasks.map((t) => latestTask(qc, t))
    const results = await Promise.allSettled(before.map((t) => update.mutateAsync({ id: t.id, input: taskToInput(t, dueAt) })))
    const moved = before.filter((_, i) => results[i].status === 'fulfilled')
    if (!moved.length) return void toast({ message: 'That did not save', tone: 'danger' })
    const lost = before.length - moved.length
    const what = moved.length === 1 ? `Moved "${moved[0].title}" to ${label}` : `Moved ${moved.length} tasks to ${label}`
    toast({
      message: lost ? `${what}. ${lost} did not save` : what,
      action: {
        label: 'Undo',
        onClick: () => moved.forEach((t) => update.mutate({ id: t.id, input: taskToInput(latestTask(qc, t), t.dueAt) })),
      },
    })
  }

  async function drop(task: TaskItem) {
    await remove.mutateAsync(task.id)
    toast({
      message: `Dropped "${task.title}"`,
      action: { label: 'Undo', onClick: () => restore.mutate(task.id) },
    })
  }

  return { setDone, reschedule, drop }
}
