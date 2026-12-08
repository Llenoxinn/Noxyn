import { useCompleteTask, useCreateTask, useDeleteTask, useUpdateTask } from '../../api/hooks'
import type { TaskInput, TaskItem } from '../../api/types'
import { useToast } from '../../components/ui'

export function taskToInput(task: TaskItem, dueAt: string | null = task.dueAt): TaskInput {
  return {
    title: task.title,
    details: task.details,
    courseCode: task.courseCode,
    type: task.type,
    priority: task.priority,
    dueAt,
  }
}

/** Complete / reschedule / drop with an Undo toast each. Shared by Today and Tasks. */
export function useTaskActions() {
  const complete = useCompleteTask()
  const update = useUpdateTask()
  const remove = useDeleteTask()
  const create = useCreateTask()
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
    await Promise.all(tasks.map((t) => update.mutateAsync({ id: t.id, input: taskToInput(t, dueAt) })))
    toast({
      message: tasks.length === 1 ? `Moved "${tasks[0].title}" to ${label}` : `Moved ${tasks.length} tasks to ${label}`,
      action: {
        label: 'Undo',
        onClick: () => tasks.forEach((t) => update.mutate({ id: t.id, input: taskToInput(t) })),
      },
    })
  }

  async function drop(task: TaskItem) {
    await remove.mutateAsync(task.id)
    toast({
      message: `Dropped "${task.title}"`,
      action: { label: 'Undo', onClick: () => create.mutate(taskToInput(task)) },
    })
  }

  return { setDone, reschedule, drop }
}
