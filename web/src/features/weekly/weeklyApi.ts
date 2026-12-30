import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { api, queryString } from '../../api/client'
import { useTasks } from '../../api/hooks'
import type { TaskItem } from '../../api/types'
import type { FocusStats } from '../focus/focusApi'

/** One Manila week, Monday to Sunday, and the load of the week after it. Dates are "yyyy-MM-dd". */
export interface WeeklyReview {
  weekStart: string
  weekEnd: string
  finished: TaskItem[]
  slipped: TaskItem[]
  study: FocusStats
  cardsDue: number
  /** Cards due now or before the coming week ends. */
  cardsDueByNextWeek: number
  nextWeek: { date: string; classHours: number; tasks: TaskItem[] }[]
}

export const weeklyKey = ['weekly'] as const

export function useWeeklyReview(date: string | undefined) {
  const qc = useQueryClient()
  // Ticking or moving a task refetches the task lists; follow them, so this page never shows the old week.
  const { dataUpdatedAt } = useTasks()
  useEffect(() => {
    void qc.invalidateQueries({ queryKey: weeklyKey })
  }, [qc, dataUpdatedAt])
  return useQuery({
    queryKey: [...weeklyKey, date ?? 'now'],
    queryFn: () => api<WeeklyReview>(`/weekly${queryString({ date })}`),
    staleTime: 0,
  })
}
