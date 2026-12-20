import { useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { keys, useUpdateTask } from '../../api/hooks'
import type { TaskItem } from '../../api/types'
import { useToast } from '../../components/ui'
import { taskInputWithDue } from '../../lib/calendar'
import { formatManila } from '../../lib/dates'

/** The newest copy of a task in any cached task list, so a PUT never sends a stale snapshot. */
export function latestTask(qc: QueryClient, fallback: TaskItem): TaskItem {
  let best = fallback
  for (const [, list] of qc.getQueriesData<TaskItem[]>({ queryKey: keys.tasks })) {
    for (const t of list ?? []) if (t.id === fallback.id && t.updatedAt >= best.updatedAt) best = t
  }
  return best
}

/**
 * Sets a task's dueAt through the normal update hook (PUT of the full TaskInput built from the
 * latest cached task). Shows a toast with Undo, which restores only the due date it changed.
 */
export function useScheduleTask() {
  const qc = useQueryClient()
  const update = useUpdateTask()
  const { toast } = useToast()

  return useCallback(
    (task: TaskItem, dueAt: string) => {
      const current = latestTask(qc, task)
      update.mutate(
        { id: task.id, input: taskInputWithDue(current, dueAt) },
        {
          onSuccess: () =>
            toast({
              message: `Scheduled "${current.title}" for ${formatManila(dueAt, 'EEE d MMM, h:mm a')}`,
              action: {
                label: 'Undo',
                onClick: () => update.mutate({ id: task.id, input: taskInputWithDue(latestTask(qc, task), current.dueAt) }),
              },
            }),
          onError: () => toast({ message: `Could not schedule "${current.title}". Try again.`, tone: 'danger' }),
        },
      )
    },
    [qc, update, toast],
  )
}
