import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'
import { keys } from '../../api/hooks'
import type { TaskType } from '../../api/types'

/** A field whose value in the file is new. `kept` means you edited it on the task, so your value stays. */
export interface ImportChange {
  field: 'title' | 'details' | 'dueAt'
  current: string | null
  incoming: string | null
  kept: boolean
}

export type ImportStatus = 'new' | 'updated' | 'kept' | 'unchanged' | 'removed'

export interface ImportItem {
  externalId: string
  title: string
  details: string | null
  dueAt: string
  allDay: boolean
  repeats: boolean
  courseCode: string | null
  type: TaskType
  status: ImportStatus
  changes: ImportChange[]
}

export interface ImportPreview {
  items: ImportItem[]
  /** Why some events in the file cannot be used. */
  skipped: string[]
}

export interface ImportChoice {
  externalId: string
  courseCode: string | null
}

/** Reads the file's text on the server and says what an import would do. Changes nothing. */
export function useIcsPreview() {
  return useMutation({ mutationFn: (text: string) => api<ImportPreview>('/import/ics/preview', { method: 'POST', body: { text } }) })
}

export function useIcsImport() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { text: string; items: ImportChoice[] }) =>
      api<{ created: number; updated: number }>('/import/ics', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.tasks }),
  })
}
