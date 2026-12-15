import type { QueryClient } from '@tanstack/react-query'
import { keys } from '../../api/hooks'
import type { TaskItem } from '../../api/types'

/** The newest copy of a task in any cached task list, so a PUT never sends a stale snapshot. */
export function latestTask(qc: QueryClient, fallback: TaskItem): TaskItem {
  let best = fallback
  for (const [, list] of qc.getQueriesData<TaskItem[]>({ queryKey: keys.tasks })) {
    for (const t of list ?? []) if (t.id === fallback.id && t.updatedAt >= best.updatedAt) best = t
  }
  return best
}
