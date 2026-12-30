import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { api } from '../../api/client'
import { useTasks } from '../../api/hooks'
import type { ReviewCard, TaskItem } from '../../api/types'

export interface ExamPlan {
  task: TaskItem
  /** The notes chosen for this exam. */
  noteIds: number[]
  /** All flashcards in those notes. */
  cards: number
  dueCards: ReviewCard[]
  /** Focus time already spent on the exam task. */
  focusMinutes: number
  /** Suggested focus blocks before the exam, clear of classes. */
  blocks: { startAt: string; minutes: number }[]
}

export const examKey = ['exam'] as const

export function useExamPlan(taskId: number | undefined) {
  const qc = useQueryClient()
  // The plan holds the task, so follow the task lists: editing the exam must move the countdown and the blocks.
  const { dataUpdatedAt } = useTasks({ status: 'open' })
  const seen = useRef(dataUpdatedAt)
  useEffect(() => {
    if (seen.current !== dataUpdatedAt && seen.current !== 0) void qc.invalidateQueries({ queryKey: examKey })
    seen.current = dataUpdatedAt
  }, [qc, dataUpdatedAt])
  return useQuery({
    queryKey: [...examKey, taskId],
    queryFn: () => api<ExamPlan>(`/exams/${taskId}`),
    enabled: taskId !== undefined,
    staleTime: 0,
  })
}

export function useSaveExamNotes(taskId: number) {
  const qc = useQueryClient()
  return useMutation({
    // One at a time and in order, so quick clicks cannot leave an older choice saved last.
    scope: { id: `exam-notes-${taskId}` },
    mutationFn: (noteIds: number[]) => api<ExamPlan>(`/exams/${taskId}/notes`, { method: 'PUT', body: { noteIds } }),
    onSuccess: (plan) => qc.setQueryData([...examKey, taskId], plan),
  })
}
