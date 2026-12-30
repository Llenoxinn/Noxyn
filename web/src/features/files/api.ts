import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, API_BASE, ApiError } from '../../api/client'
import type { TaskType, ValidationProblemDetails } from '../../api/types'

export interface StoredFile {
  id: number
  courseCode: string
  name: string
  kind: 'pdf' | 'pptx' | 'ppt' | 'docx' | 'doc'
  week: number | null
  isSyllabus: boolean
  /** Null for a file without pages (slides, documents). */
  pageCount: number | null
  /** The page last open; 0 means never opened. */
  currentPage: number
  size: number
  addedAt: string
  /** The copy is gone from the data folder. */
  missing: boolean
}

export interface SyllabusDate {
  title: string
  date: string
  type: TaskType
}

export interface Syllabus {
  /** One place per week; null where the week could not be read with confidence. */
  weeks: (string | null)[]
  grade: { label: string; percent: number }[]
  dates: SyllabusDate[]
  /** Rows shown word for word, because placing them would be a guess. */
  unreadWeeks: string[]
  unreadGrade: string[]
}

export interface PageText {
  page: number
  width: number
  height: number
  lines: { text: string; x: number; y: number; w: number; h: number }[]
}

export interface Highlight {
  id: number
  fileId: number
  page: number
  text: string
  /** x, y, width, height quadruples, each a fraction of the page. */
  position: number[]
}

export const filesKey = ['files'] as const

/** The API's own words for a failed request: a field error, or a problem's detail. */
export function errorText(error: unknown, fallback = 'That did not save.') {
  if (!(error instanceof ApiError)) return fallback
  const problem = error.problem as (ValidationProblemDetails & { detail?: string }) | null
  return Object.values(error.fieldErrors)[0] ?? problem?.detail ?? fallback
}

/** The file itself is the body: the API takes no forms, so no other web page can send one. */
export async function sendFile(path: string, method: 'POST' | 'PUT', file: Blob): Promise<StoredFile> {
  const response = await fetch(`${API_BASE}${path}`, { method, headers: { 'Content-Type': 'application/octet-stream' }, body: file })
  if (!response.ok) throw new ApiError(response.status, (await response.json().catch(() => null)) as ValidationProblemDetails | null)
  return (await response.json()) as StoredFile
}

export const pageUrl = (file: StoredFile, page: number) => `${API_BASE}/files/${file.id}/pages/${page}?v=${file.size}`

export function useFiles() {
  return useQuery({ queryKey: filesKey, queryFn: () => api<StoredFile[]>('/files') })
}

export function useSyllabus(file: StoredFile | undefined) {
  return useQuery({
    queryKey: ['syllabus', file?.id, file?.size],
    queryFn: () => api<Syllabus>(`/files/${file!.id}/syllabus`),
    enabled: !!file && !file.missing,
    staleTime: Infinity,
    retry: false,
  })
}

export function usePageText(file: StoredFile, page: number) {
  return useQuery({
    queryKey: ['pagetext', file.id, file.size, page],
    queryFn: () => api<PageText>(`/files/${file.id}/pages/${page}/text`),
    staleTime: Infinity,
    retry: false,
  })
}

export function useHighlights(fileId: number) {
  return useQuery({ queryKey: ['highlights', fileId], queryFn: () => api<Highlight[]>(`/files/${fileId}/highlights`) })
}

export function useSetPage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, page }: { id: number; page: number }) => api<StoredFile>(`/files/${id}`, { method: 'PATCH', body: { currentPage: page } }),
    // Shown at once, so the stepper does not wait for the save.
    onMutate: ({ id, page }) => qc.setQueryData<StoredFile[]>(filesKey, (list) => list?.map((f) => (f.id === id ? { ...f, currentPage: page } : f))),
    onError: () => qc.invalidateQueries({ queryKey: filesKey }),
  })
}
