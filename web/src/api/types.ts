// Types for the local API contract (docs/specs/m2-full-app.md).
// Dates are ISO 8601 UTC strings; show them in Asia/Manila via lib/dates.ts.

export interface Course {
  code: string
  title: string
  /** Practice = the DOJO area (M7): it holds notes but is not a semester course. */
  type: 'GE' | 'Major' | 'PE' | 'Practice'
  units: number
  credited: boolean
  /** The chosen pixel mark (a key of MARKS in design/marks.ts) and "#rrggbb" colour; null means the default. */
  mark?: string | null
  color?: string | null
}

/** PATCH /api/courses/{code}: send both; null goes back to the default. */
export interface CourseLook {
  mark: string | null
  color: string | null
}

/** GET /api/backups/latest. */
export interface BackupInfo {
  folder: string
  /** UTC ISO write time of the newest backup file; null when there is none. */
  lastBackupAt: string | null
}

export type TaskType = 'assignment' | 'exam' | 'quiz' | 'reading' | 'project' | 'other'
export type Priority = 'low' | 'normal' | 'high'

export interface TaskItem {
  id: number
  title: string
  details: string | null
  courseCode: string | null
  type: TaskType
  priority: Priority
  dueAt: string | null
  /** When the owner plans to start (UTC); null or absent when not planned. */
  plannedStartAt?: string | null
  /** 5-600 minutes in steps of 5. */
  estimateMinutes?: number | null
  completedAt: string | null
  createdAt: string
  updatedAt: string
  /** Shared by the occurrences of a weekly series; null for a one-off task. */
  seriesId?: string | null
}

/** title 1-200 chars */
export interface TaskInput {
  title: string
  details?: string | null
  courseCode?: string | null
  type: TaskType
  priority: Priority
  dueAt?: string | null
  /** PUT replaces the whole task, so leaving these out clears them. Ignored when creating a series. */
  plannedStartAt?: string | null
  estimateMinutes?: number | null
}

/** A weekly series. `time` is Manila "HH:mm"; dates are Manila "yyyy-MM-dd"; days are 0 (Sunday) to 6. */
export interface TaskSeriesInput extends Omit<TaskInput, 'dueAt' | 'plannedStartAt' | 'estimateMinutes'> {
  days: number[]
  time: string
  startDate: string
  endDate: string
  /** Dates of the series to leave out. */
  excludeDates?: string[]
}

/** Which occurrences of a series an edit or delete applies to. */
export type TaskScope = 'one' | 'later'

export interface ScheduleSlot {
  id: number
  courseCode: string
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6 // 0 = Sunday
  startTime: string // "HH:mm"
  endTime: string // "HH:mm", after startTime
  room: string | null
  kind: 'lecture' | 'lab' | 'other'
  /** First and last Manila date "yyyy-MM-dd" the class meets; null means the semester's date (or no limit). */
  startDate?: string | null
  endDate?: string | null
}
export type ScheduleSlotInput = Omit<ScheduleSlot, 'id'>

/** The semester's first and last day, Manila "yyyy-MM-dd", and its name. Any may be null. */
export interface Semester {
  startDate: string | null
  endDate: string | null
  /** At most 80 characters. PUT replaces the whole semester, so leaving it out clears it. */
  name?: string | null
}

export interface NoteSummary {
  id: number
  courseCode: string
  title: string
  tags: string[]
  updatedAt: string
  excerpt: string // at most 160 chars of plain text
  cardCount?: number
}

/** Why a ```review block in a note is not a card. `line` counts from 1. */
export interface CardProblem {
  line: number
  problem: string
}

/** body is Markdown */
export interface Note extends Omit<NoteSummary, 'excerpt'> {
  body: string
  createdAt: string
  /** Sent with a single note (GET, POST and PUT), not with lists. */
  cardProblems?: CardProblem[]
}

/** title 1-200 chars */
export interface NoteInput {
  courseCode: string
  title: string
  body: string
  tags: string[]
}

export interface ClassroomStatus {
  connected: boolean
  mode: 'sample'
}

export interface ClassroomItem {
  id: string
  courseCode: string
  title: string
  dueAt: string | null
  state: 'assigned' | 'turned_in' | 'graded'
  sample: true
}

export interface ClassroomAnnouncement {
  id: string
  courseCode: string
  text: string
  postedAt: string
  sample: true
}

export interface TaskFilters {
  courseCode?: string
  status?: 'open' | 'done' | 'all'
  from?: string
  to?: string
}

export interface NoteFilters {
  courseCode?: string
  q?: string
}

/** What a restore file holds, from POST /api/restore/preview. */
export interface RestoreCounts {
  tasks: number
  schedule: number
  notes: number
  reviewCards: number
  focus: number
  /** Null when the file is from before Dojo: then Dojo and Career stay as they are. */
  dojoCheckIns: number | null
  careerProgress: number | null
  /** Null or absent when the file is from before Files: then the list of files stays as it is. */
  files?: number | null
  highlights?: number | null
  /** Listed files whose copy is not on this computer: a backup holds the list, not the files. */
  filesWithoutCopy?: number | null
  /** Null or absent when the file is from before absences/course links: then they stay as they are. */
  absences?: number | null
  courseLinks?: number | null
}

/** POST /api/restore: what was restored and the backup file made just before. */
export interface RestoreResult {
  restored: RestoreCounts
  backup: string
}

/** ASP.NET Core ValidationProblemDetails (400 responses). */
export interface ValidationProblemDetails {
  type?: string
  title?: string
  status?: number
  detail?: string
  errors?: Record<string, string[]>
}

/** A flashcard parsed from a note's Q:/A: pair. Box is the Leitner box 1-5. */
export interface ReviewCard {
  /** "code" and "trace" come from ```review blocks in a note; their question is in `payload`. */
  kind?: 'card' | 'trace' | 'code'
  /** JSON; null for a plain card. */
  payload?: string | null
  cardKey: string
  noteId: number
  noteTitle: string
  courseCode: string
  question: string
  answer: string
  box: number
  dueAt: string
}

export interface ReviewStats {
  total: number
  byCourse: { courseCode: string; due: number }[]
  /** All cards in each Leitner box, 1 to 5. */
  boxes?: number[]
  nextDueAt: string | null
  /** Cards due on each of the next 14 Manila days, index 0 = tomorrow. */
  coming?: number[]
  /** How many code and trace questions there are, due or not. */
  questions?: number
}

export type ReviewResult = 'again' | 'good'
