import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api, API_BASE, queryString } from './client'
import { withSemester } from '../lib/schedule'
import type {
  BackupInfo,
  ClassroomAnnouncement,
  ClassroomItem,
  ClassroomStatus,
  Course,
  CourseLook,
  Note,
  NoteFilters,
  NoteInput,
  NoteSummary,
  ReviewCard,
  ReviewResult,
  RestoreCounts,
  RestoreResult,
  ReviewStats,
  ScheduleSlot,
  Semester,
  ScheduleSlotInput,
  TaskFilters,
  TaskInput,
  TaskItem,
  TaskScope,
  TaskSeriesInput,
} from './types'

export function createQueryClient(retry: number | false = 1) {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry, refetchOnWindowFocus: false } },
  })
}

/** Query keys. Mutations invalidate the root key, so every screen refreshes. */
export const keys = {
  courses: ['courses'] as const,
  tasks: ['tasks'] as const,
  schedule: ['schedule'] as const,
  semester: ['semester'] as const,
  notes: ['notes'] as const,
  review: ['review'] as const,
  classroom: ['classroom'] as const,
  backup: ['backup'] as const,
}

// ---- courses ----
export function useCourses() {
  return useQuery({ queryKey: keys.courses, queryFn: () => api<Course[]>('/courses'), staleTime: Infinity })
}

/** Semester courses only: the DOJO practice area is left out of the sidebar, tasks, schedule and per-course counts (P8). */
export function isSemesterCourse(course: Course) {
  return course.type !== 'Practice'
}

/** useCourses without practice areas. Notes, Review, Focus and course pages keep using useCourses so DOJO notes stay reachable. */
export function useSemesterCourses() {
  return useQuery({
    queryKey: keys.courses,
    queryFn: () => api<Course[]>('/courses'),
    staleTime: Infinity,
    select: (courses: Course[]) => (Array.isArray(courses) ? courses.filter(isSemesterCourse) : courses),
  })
}

/** Changes a course's mark and colour, the only editable parts (P8). */
export function useUpdateCourse() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ code, look }: { code: string; look: CourseLook }) =>
      api<Course>(`/courses/${encodeURIComponent(code)}`, { method: 'PATCH', body: look }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.courses }),
  })
}

// ---- tasks ----
export function useTasks(filters: TaskFilters = {}) {
  return useQuery({
    queryKey: [...keys.tasks, filters],
    queryFn: () => api<TaskItem[]>(`/tasks${queryString(filters)}`),
  })
}

export function useCreateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: TaskInput) => api<TaskItem>('/tasks', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.tasks }),
  })
}

/** Creates every occurrence of a weekly series at once. */
export function useCreateTaskSeries() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: TaskSeriesInput) => api<TaskItem[]>('/tasks/series', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.tasks }),
  })
}

export function useUpdateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input, scope = 'one' }: { id: number; input: TaskInput; scope?: TaskScope }) =>
      api<TaskItem>(`/tasks/${id}${scope === 'later' ? '?scope=later' : ''}`, { method: 'PUT', body: input }),
    onSuccess: (saved) => {
      // Put the saved copy in the cache first, so an Undo pressed before the refetch lands is built from it.
      qc.setQueriesData<TaskItem[]>({ queryKey: keys.tasks }, (list) => list?.map((t) => (t.id === saved.id ? saved : t)))
      return qc.invalidateQueries({ queryKey: keys.tasks })
    },
  })
}

export function useCompleteTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, completed }: { id: number; completed: boolean }) =>
      api<TaskItem>(`/tasks/${id}/complete`, { method: 'PATCH', body: { completed } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.tasks }),
  })
}

export function useDeleteTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<void>(`/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.tasks }),
  })
}

/** Deletes a task and the open occurrences of its series after it. Returns every deleted id, for Undo. */
export function useDeleteTaskAndLater() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<{ ids: number[] }>(`/tasks/${id}?scope=later`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.tasks }),
  })
}

/** Undoes a delete: the task comes back with its original id. */
export function useRestoreTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<TaskItem>(`/tasks/${id}/restore`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.tasks }),
  })
}

// ---- schedule ----
export function useSchedule() {
  return useQuery({ queryKey: keys.schedule, queryFn: () => api<ScheduleSlot[]>('/schedule') })
}

/** The schedule with each class's first and last date filled in from the semester. For showing classes on dates. */
export function useClassSchedule() {
  const schedule = useSchedule()
  const semester = useSemester()
  // Without the semester, classes would show past its end, so wait for it and treat its failure as a failure.
  const data = useMemo(
    () => (schedule.data && semester.data ? withSemester(schedule.data, semester.data) : undefined),
    [schedule.data, semester.data],
  )
  return { data, isPending: schedule.isPending || semester.isPending, isError: schedule.isError || semester.isError }
}

export function useSemester() {
  return useQuery({ queryKey: keys.semester, queryFn: () => api<Semester>('/semester') })
}

export function useSaveSemester() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: Semester) => api<Semester>('/semester', { method: 'PUT', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.semester }),
  })
}

export function useCreateSlot() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: ScheduleSlotInput) => api<ScheduleSlot>('/schedule', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.schedule }),
  })
}

export function useUpdateSlot() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: ScheduleSlotInput }) =>
      api<ScheduleSlot>(`/schedule/${id}`, { method: 'PUT', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.schedule }),
  })
}

export function useDeleteSlot() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<void>(`/schedule/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.schedule }),
  })
}

// ---- notes ----
export function useNotes(filters: NoteFilters = {}) {
  return useQuery({
    queryKey: [...keys.notes, 'list', filters],
    queryFn: () => api<NoteSummary[]>(`/notes${queryString(filters)}`),
  })
}

export function useNote(id: number | undefined) {
  return useQuery({
    queryKey: [...keys.notes, 'detail', id],
    queryFn: () => api<Note>(`/notes/${id}`),
    enabled: id !== undefined && Number.isFinite(id),
  })
}

/** Notes whose body contains `[[<this note's title>]]`. Refreshed by any note mutation. */
export function useBacklinks(id: number | undefined) {
  return useQuery({
    queryKey: [...keys.notes, 'backlinks', id],
    queryFn: () => api<NoteSummary[]>(`/notes/${id}/backlinks`),
    enabled: id !== undefined && Number.isFinite(id),
  })
}

export function useCreateNote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: NoteInput) => api<Note>('/notes', { method: 'POST', body: input }),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: keys.notes }), qc.invalidateQueries({ queryKey: keys.review })]),
  })
}

export function useUpdateNote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: NoteInput }) =>
      api<Note>(`/notes/${id}`, { method: 'PUT', body: input }),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: keys.notes }), qc.invalidateQueries({ queryKey: keys.review })]),
  })
}

export function useDeleteNote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<void>(`/notes/${id}`, { method: 'DELETE' }),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: keys.notes }), qc.invalidateQueries({ queryKey: keys.review })]),
  })
}

// ---- classroom (sample data only in M2) ----
export function useClassroomStatus() {
  return useQuery({
    queryKey: [...keys.classroom, 'status'],
    queryFn: () => api<ClassroomStatus>('/classroom/status'),
  })
}

export function useClassroomCoursework() {
  return useQuery({
    queryKey: [...keys.classroom, 'coursework'],
    queryFn: () => api<ClassroomItem[]>('/classroom/coursework'),
  })
}

export function useClassroomAnnouncements() {
  return useQuery({
    queryKey: [...keys.classroom, 'announcements'],
    queryFn: () => api<ClassroomAnnouncement[]>('/classroom/announcements'),
  })
}

// ---- export ----
/** Plain URL for a download link: <a href={exportUrl}>. */
export const exportUrl = `${API_BASE}/export`

/** Checks an export file and counts what it holds. Changes nothing. */
export function useRestorePreview() {
  return useMutation({ mutationFn: (file: unknown) => api<RestoreCounts>('/restore/preview', { method: 'POST', body: file }) })
}

/** Replaces the data with an export file (the API backs up first), then refreshes every screen. */
export function useRestore() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (file: unknown) => api<RestoreResult>('/restore', { method: 'POST', body: file }),
    onSuccess: () => qc.invalidateQueries(),
  })
}

// ---- backups ----
/** Where the daily backups go and when the last one was written. */
export function useBackupInfo() {
  return useQuery({ queryKey: keys.backup, queryFn: () => api<BackupInfo>('/backups/latest') })
}

// ---- review (spaced repetition) ----
export function useReviewDue(courseCode?: string) {
  return useQuery({
    queryKey: [...keys.review, 'due', courseCode ?? ''],
    queryFn: () => api<ReviewCard[]>(`/review/due${queryString({ courseCode })}`),
    staleTime: 0,
  })
}

export function useReviewStats(course?: string) {
  const key = course ? [...keys.review, 'stats', course] : [...keys.review, 'stats']
  return useQuery({ queryKey: key, queryFn: () => api<ReviewStats>(`/review/stats${queryString({ course })}`) })
}

export function useReviewCard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ cardKey, result }: { cardKey: string; result: ReviewResult }) =>
      api<ReviewCard>(`/review/${cardKey}`, { method: 'POST', body: { result } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...keys.review, 'stats'] }),
  })
}
