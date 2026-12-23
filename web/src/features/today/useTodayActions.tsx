/** Moving and deleting from Today, each with a slip that takes it back. */
import { useQueryClient } from '@tanstack/react-query'
import { useDeleteTask, useRestoreTask, useUpdateTask } from '../../api/hooks'
import type { TaskItem } from '../../api/types'
import { useToast } from '../../components/ui'
import { Sound } from '../../lib/sound'
import { dayLabel, daysFrom } from '../../lib/tags'
import { CourseMark } from '../../nx/Mark'
import { latestTask } from '../tasks/latestTask'
import { taskToInput } from '../tasks/useTaskActions'
import { lateDue, movedDue } from './todayModel'

export function useTodayActions(now: Date) {
  const qc = useQueryClient()
  const update = useUpdateTask()
  const remove = useDeleteTask()
  const restore = useRestoreTask()
  const { toast } = useToast()
  const failed = () => toast({ message: 'That did not save', tone: 'danger' })

  /** PUT the whole task with another deadline, built from the newest copy of it. */
  const put = (task: TaskItem, dueAt: string | null) => update.mutateAsync({ id: task.id, input: taskToInput(latestTask(qc, task), dueAt) })

  /** Moves the deadlines and offers to put back exactly the ones that were there. */
  async function move(tasks: TaskItem[], to: (t: TaskItem) => string, message: string, about: { sub?: string; mark?: React.ReactNode } = {}) {
    const before = tasks.map((t) => latestTask(qc, t))
    Sound.play('done')
    const results = await Promise.allSettled(before.map((t) => put(t, to(t))))
    const moved = before.filter((_, i) => results[i].status === 'fulfilled')
    if (!moved.length) return void failed()
    const lost = before.length - moved.length
    toast({
      message: lost ? `${message}. ${lost} did not save` : message,
      ...about,
      action: { label: 'Undo', onClick: () => void Promise.all(moved.map((t) => put(t, t.dueAt))).catch(failed) },
    })
  }

  return {
    later(task: TaskItem, days: number) {
      const dueAt = movedDue(task.dueAt, days, now)
      return move([task], () => dueAt, `Moved to ${dayLabel(daysFrom(dueAt, now), now)}`, { sub: task.title, mark: <CourseMark code={task.courseCode} /> })
    },
    moveLate(tasks: TaskItem[]) {
      const { dueAt, time } = lateDue(now)
      return move(tasks, () => dueAt, `Moved to tonight, ${time}`)
    },
    async drop(task: TaskItem) {
      try {
        await remove.mutateAsync(task.id)
      } catch {
        return void failed()
      }
      toast({ message: 'Deleted', sub: task.title, mark: <CourseMark code={task.courseCode} />, action: { label: 'Undo', onClick: () => restore.mutate(task.id, { onError: failed }) } })
    },
  }
}
