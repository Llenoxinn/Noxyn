import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, queryString } from '../../api/client'
import type { SessionRecord } from './timerMachine'
import type { FocusRange } from './focusLib'

export interface FocusSessionItem {
  id: number
  courseCode: string | null
  taskId: number | null
  startedAt: string
  endedAt: string
  plannedMinutes: number
  completed: boolean
}

export interface FocusStats {
  totalMinutes: number
  byCourse: { courseCode: string | null; minutes: number }[]
  byDay: { date: string; minutes: number }[]
}

export const focusKey = ['focus'] as const

export function useFocusSessions(range: FocusRange) {
  return useQuery({
    queryKey: [...focusKey, 'sessions', range],
    queryFn: () => api<FocusSessionItem[]>(`/focus${queryString(range)}`),
  })
}

export function useFocusStats(range: FocusRange) {
  return useQuery({
    queryKey: [...focusKey, 'stats', range],
    queryFn: () => api<FocusStats>(`/focus/stats${queryString(range)}`),
  })
}

export function useCreateFocusSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (record: SessionRecord) => api<unknown>('/focus', { method: 'POST', body: record }),
    onSuccess: () => qc.invalidateQueries({ queryKey: focusKey }),
  })
}
