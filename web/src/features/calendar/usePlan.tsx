import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { api } from '../../api/client'
import { keys } from '../../api/hooks'
import type { TaskInput, TaskItem } from '../../api/types'
import { useToast } from '../../components/ui'
import { formatDayKey, minutesToTime } from '../../lib/calendar'
import { Sound } from '../../lib/sound'
import { latestTask } from '../tasks/latestTask'
import { taskToInput } from '../tasks/useTaskActions'
import { AnyMark } from './draw'
import { lengthOf, minutesOfDay } from './plan'
import { manilaDateKey } from '../../lib/dates'

export type PlanFields = Pick<TaskInput, 'plannedStartAt' | 'estimateMinutes'>

const KEY = ['calendar-plan']

/**
 * Saves a task's planned block. PUT replaces the whole task, so everything else is sent back as it is; dueAt is
 * never changed. Saves go one after another, the screen changes at once, and the slip offers a real Undo.
 */
export function usePlan() {
  const qc = useQueryClient()
  const { toast } = useToast()
  const { mutateAsync } = useMutation({
    mutationKey: KEY,
    scope: { id: KEY[0] },
    mutationFn: ({ id, input }: { id: number; input: TaskInput }) => api<TaskItem>(`/tasks/${id}`, { method: 'PUT', body: input }),
    // Refetch once the last one in the queue is through, so an older answer never overwrites a newer move.
    onSettled: () => (qc.isMutating({ mutationKey: KEY }) === 1 ? qc.invalidateQueries({ queryKey: keys.tasks }) : undefined),
  })

  return useCallback(
    function save(task: TaskItem, fields: PlanFields, offerUndo = false) {
      const current = latestTask(qc, task)
      const before: PlanFields = { plannedStartAt: current.plannedStartAt ?? null, estimateMinutes: current.estimateMinutes ?? null }
      const next = { ...current, ...fields }
      void qc.cancelQueries({ queryKey: keys.tasks })
      qc.setQueriesData<TaskItem[]>({ queryKey: keys.tasks }, (list) => list?.map((t) => (t.id === task.id ? next : t)))
      mutateAsync({ id: task.id, input: taskToInput(next) }).then(
        () => {
          if (!offerUndo || !next.plannedStartAt) return
          const start = minutesOfDay(next.plannedStartAt)
          toast({
            message: `${formatDayKey(manilaDateKey(next.plannedStartAt), 'EEE d')}, ${minutesToTime(start)} to ${minutesToTime(start + lengthOf(next))}`,
            sub: next.title,
            mark: <AnyMark code={next.courseCode} size={21} />,
            action: { label: 'Undo', onClick: () => save(task, before) },
          })
        },
        () => {
          Sound.play('no')
          toast({ message: 'That did not save', tone: 'danger', action: { label: 'Try again', onClick: () => save(task, fields, offerUndo) } })
        },
      )
    },
    [qc, toast, mutateAsync],
  )
}
