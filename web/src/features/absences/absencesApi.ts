import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'

export interface AbsenceInput {
  courseCode: string
  /** Manila "yyyy-MM-dd" */
  date: string
  hours: number
  note: string | null
}
export interface Absence extends AbsenceInput {
  id: number
}

/** near: missing one more meeting would pass the limit. unknown: no class hours yet, so no limit. */
export interface AbsenceSummary {
  courseCode: string
  percent: number
  classHours: number | null
  classHoursTyped: boolean
  limitHours: number | null
  usedHours: number
  remainingHours: number | null
  status: 'ok' | 'near' | 'over' | 'unknown'
  absences: Absence[]
}

export const absencesKey = ['absences'] as const

export function useAbsences() {
  // The limit depends on the schedule and the semester, which are edited on another page, so always ask again.
  return useQuery({ queryKey: absencesKey, queryFn: () => api<AbsenceSummary[]>('/absences'), staleTime: 0 })
}

function useAbsenceMutation<T, R>(mutationFn: (input: T) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn, onSuccess: () => qc.invalidateQueries({ queryKey: absencesKey }) })
}

export function useAddAbsence() {
  return useAbsenceMutation((input: AbsenceInput) => api<Absence>('/absences', { method: 'POST', body: input }))
}

export function useDeleteAbsence() {
  return useAbsenceMutation((id: number) => api<void>(`/absences/${id}`, { method: 'DELETE' }))
}

export function useSaveAbsenceLimit() {
  return useAbsenceMutation(({ courseCode, ...body }: { courseCode: string; percent: number; classHours: number | null }) =>
    api<unknown>(`/absences/limits/${encodeURIComponent(courseCode)}`, { method: 'PUT', body }),
  )
}
