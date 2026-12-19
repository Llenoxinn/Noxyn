import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, queryString } from '../../api/client'
import type { SessionRecord } from './timerMachine'
import type { FocusRange } from './focusLib'

export interface FocusStats {
  totalMinutes: number
  byCourse: { courseCode: string | null; minutes: number }[]
  byDay: { date: string; minutes: number }[]
}

export const focusKey = ['focus'] as const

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
