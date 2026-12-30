import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { api, queryString } from '../../api/client'
import { useClassSchedule, useReviewStats, useSemester, useTasks } from '../../api/hooks'
import type { ReviewStats, ScheduleSlot, Semester, TaskItem } from '../../api/types'
import { courseToken } from '../../design/themes'
import { addDays, dayOfWeekOf, formatDayKey } from '../../lib/calendar'
import { manilaDateKey, startOfManilaDay, toManila } from '../../lib/dates'
import { runsOn } from '../../lib/schedule'
import type { CareerItemView } from '../dojo/careerApi'
import { useCareerItems } from '../dojo/careerApi'
import type { DojoCategory, DojoStats } from '../dojo/dojoApi'
import { useDojoStats } from '../dojo/dojoApi'
import { focusKey, useFocusStats } from '../focus/focusApi'
import type { FocusRange } from '../focus/focusLib'
import { last7Range } from '../focus/focusLib'
import type { CityBlock } from '../../nx/viz/City'
import type { RackRow } from '../../nx/viz/Rack'
import type { WeekClass, WeekDue, WeekPlan } from '../../nx/viz/Week'
import type { CareerLine, CareerStop, StopStatus } from '../../nx/viz/geometry'
import { BELT_GOAL, CAREER_LINES } from '../../nx/viz/geometry'
import { SEMESTER_NAME, dur, semesterWeek } from '../../shell/walk'

export type PosterKind = 'semester' | 'calendar' | 'review' | 'dojo' | 'focus' | 'career'
export type PosterSize = 'story' | 'post' | 'square' | 'wide' | 'a4'
export type PosterFormat = 'png' | 'pdf'
export type PosterPart = 'week' | 'piles' | 'coming' | 'belt' | 'rack' | 'city' | 'map'

export const POSTER_KINDS: PosterKind[] = ['semester', 'calendar', 'review', 'dojo', 'focus', 'career']

export const SIZES: Record<PosterSize, { label: string; width: number; height: number }> = {
  story: { label: 'Story', width: 1080, height: 1920 },
  post: { label: 'Post', width: 1080, height: 1350 },
  square: { label: 'Square', width: 1080, height: 1080 },
  wide: { label: 'Wide', width: 1920, height: 1080 },
  a4: { label: 'A4', width: 1588, height: 2246 },
}

export const PART_META: Record<PosterPart, { name: string; aspect: number }> = {
  week: { name: 'week/', aspect: 2.5 },
  piles: { name: 'boxes/', aspect: 5 },
  coming: { name: 'coming-up/', aspect: 4.5 },
  belt: { name: 'belt/', aspect: 4.22 },
  rack: { name: 'rack/', aspect: 2.6 },
  city: { name: 'focus/', aspect: 2.4 },
  map: { name: 'career/', aspect: 2.28 },
}

export interface FocusSessionDto {
  id: number
  courseCode: string | null
  taskId: number | null
  startedAt: string
  endedAt: string
  plannedMinutes: number
  completed: boolean
}

export interface PosterData {
  schedule: ScheduleSlot[]
  tasks: TaskItem[]
  semester?: Semester
  reviewStats?: ReviewStats
  dojoStats?: DojoStats
  focusMinutes7d: number
  focusPrevMinutes7d: number
  focusBlocks: FocusSessionDto[]
  careerItems: CareerItemView[]
  now?: Date
}

export interface PosterContent {
  kind: PosterKind
  name: string
  head: string
  sub: string
  stats: [string, string][]
  parts: PosterPart[]
  partNotes: Record<PosterPart, string>
}

export interface PosterVizData {
  week: {
    classes: WeekClass[]
    plans: WeekPlan[]
    due: WeekDue[]
    label: string
  }
  piles: number[]
  coming: number[]
  belt: number[]
  rack: RackRow[]
  city: CityBlock[]
  map: Record<CareerLine, CareerStop[]>
}

const DOJO_CATEGORIES: DojoCategory[] = ['web', 'forensics', 'pwn', 'reversing', 'stego', 'osint']
const DOJO_LABELS: Record<DojoCategory, string> = {
  web: 'Web',
  forensics: 'Forensics',
  pwn: 'Pwn',
  reversing: 'Reversing',
  stego: 'Stego',
  osint: 'OSINT',
}

const DAY_MS = 86_400_000

function prev7Range(now: Date): FocusRange {
  const todayStart = startOfManilaDay(now).getTime()
  return {
    from: new Date(todayStart - 13 * DAY_MS).toISOString(),
    to: new Date(todayStart - 6 * DAY_MS).toISOString(),
  }
}

function toDecimalHour(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) + (m || 0) / 60
}

function weekBounds(now: Date) {
  const todayKey = manilaDateKey(now)
  const monKey = addDays(todayKey, -((dayOfWeekOf(todayKey) + 6) % 7))
  const sunKey = addDays(monKey, 6)
  return { todayKey, monKey, sunKey }
}

function formatHourCount(hours: number): string {
  const rounded = Math.round(hours * 10) / 10
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} h`
}

function formatHoursWord(hours: number): string {
  const rounded = Math.round(hours * 10) / 10
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} ${rounded === 1 ? 'hour' : 'hours'}`
}

function formatWeekSpan(monKey: string, sunKey: string, withYear: boolean): string {
  const sameMonth = monKey.slice(0, 7) === sunKey.slice(0, 7)
  const left = formatDayKey(monKey, sameMonth ? 'd' : 'd MMM')
  const right = formatDayKey(sunKey, withYear ? 'd MMM yyyy' : 'd MMM')
  return `${left} to ${right}`
}

export function buildWeekViz(schedule: ScheduleSlot[], tasks: TaskItem[], now: Date = new Date()): PosterVizData['week'] {
  const { monKey, sunKey } = weekBounds(now)
  const classes: WeekClass[] = []
  for (let d = 0; d < 7; d++) {
    const key = addDays(monKey, d)
    const dow = dayOfWeekOf(key)
    for (const slot of schedule) {
      if (slot.dayOfWeek === dow && runsOn(slot, key)) {
        classes.push({
          course: courseToken(slot.courseCode),
          day: d,
          from: toDecimalHour(slot.startTime),
          to: toDecimalHour(slot.endTime),
        })
      }
    }
  }

  const plans: WeekPlan[] = []
  const due: WeekDue[] = []
  for (const t of tasks) {
    if (t.completedAt) continue
    if (t.plannedStartAt) {
      const key = manilaDateKey(t.plannedStartAt)
      if (key >= monKey && key <= sunKey) {
        const wall = toManila(t.plannedStartAt)
        const from = wall.getHours() + wall.getMinutes() / 60
        const mins = t.estimateMinutes && t.estimateMinutes > 0 ? t.estimateMinutes : 60
        plans.push({ day: (dayOfWeekOf(key) + 6) % 7, from, to: from + mins / 60 })
      }
    }
    if (t.dueAt) {
      const key = manilaDateKey(t.dueAt)
      if (key >= monKey && key <= sunKey) {
        const wall = toManila(t.dueAt)
        due.push({ day: (dayOfWeekOf(key) + 6) % 7, at: wall.getHours() + wall.getMinutes() / 60 })
      }
    }
  }

  return {
    classes,
    plans,
    due,
    label: `The week of ${formatDayKey(monKey, 'd MMMM')}`,
  }
}

export function buildPosterVizData(data: PosterData): PosterVizData {
  const now = data.now ?? new Date()
  const { todayKey } = weekBounds(now)
  const week = buildWeekViz(data.schedule, data.tasks, now)

  const piles = Array.from({ length: 5 }, (_, i) => data.reviewStats?.boxes?.[i] ?? 0)
  const coming = Array.from({ length: 14 }, (_, i) => data.reviewStats?.coming?.[i] ?? 0)

  const streakDays = Math.min(BELT_GOAL, Math.max(0, data.dojoStats?.streak ?? 0))
  const heatMap = new Map((data.dojoStats?.heatmap ?? []).map((h) => [h.date, h.count]))
  const belt = Array.from({ length: streakDays }, (_, idx) => {
    const key = addDays(todayKey, -(streakDays - 1 - idx))
    return Math.max(1, heatMap.get(key) ?? 1)
  })

  const rungMap = new Map((data.dojoStats?.rungs ?? []).map((r) => [r.category, r]))
  const rack: RackRow[] = DOJO_CATEGORIES.map((id) => ({
    id,
    levels: rungMap.get(id)?.levels ?? [],
  }))

  const city: CityBlock[] = [...data.focusBlocks]
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    .map((b) => {
      const diff = Math.round((Date.parse(b.endedAt) - Date.parse(b.startedAt)) / 60_000)
      const minutes = Math.max(1, Number.isFinite(diff) && diff > 0 ? diff : b.plannedMinutes)
      const key = manilaDateKey(b.startedAt)
      return {
        course: courseToken(b.courseCode),
        minutes,
        day: key === todayKey ? 'today' : formatDayKey(key, 'EEE'),
      }
    })

  const map: Record<CareerLine, CareerStop[]> = {
    offensive: [],
    defensive: [],
    networking: [],
    ai: [],
  }
  for (const view of data.careerItems) {
    const status: StopStatus =
      view.progress?.status === 'earned'
        ? 3
        : view.progress?.status === 'in-progress'
          ? 2
          : view.progress?.status === 'planned'
            ? 1
            : 0
    if (CAREER_LINES.includes(view.item.track)) {
      map[view.item.track].push({ level: view.item.level, status })
    }
  }

  return { week, piles, coming, belt, rack, city, map }
}

export function buildPosterContent(data: PosterData, kind: PosterKind): PosterContent {
  const now = data.now ?? new Date()
  const { monKey, sunKey } = weekBounds(now)
  const week = buildWeekViz(data.schedule, data.tasks, now)

  const classHours = week.classes.reduce((sum, c) => sum + Math.max(0, c.to - c.from), 0)
  const classHoursStr = formatHourCount(classHours)

  const openWeekTasks = data.tasks.filter((t) => {
    if (t.completedAt || !t.dueAt) return false
    const key = manilaDateKey(t.dueAt)
    return key >= monKey && key <= sunKey
  })
  const dueCount = openWeekTasks.length
  const examCount = openWeekTasks.filter((t) => t.type === 'exam').length

  const boxes = Array.from({ length: 5 }, (_, i) => data.reviewStats?.boxes?.[i] ?? 0)
  const cardsTotal = data.reviewStats?.boxes ? boxes.reduce((a, b) => a + b, 0) : (data.reviewStats?.total ?? 0)
  const lastBox = boxes[4]
  const dueToday = (data.reviewStats?.byCourse ?? []).reduce((sum, c) => sum + c.due, 0)
  const comingTotal = Array.from({ length: 14 }, (_, i) => data.reviewStats?.coming?.[i] ?? 0).reduce((a, b) => a + b, 0)

  const streak = data.dojoStats?.streak ?? 0
  const rungs = data.dojoStats?.rungs ?? []
  const solved = rungs.reduce((sum, r) => sum + r.solved, 0)
  const hard = rungs.flatMap((r) => r.levels ?? []).filter((d) => d === 5).length
  const topRung = rungs.reduce<{ category: DojoCategory; solved: number }>(
    (best, r) => (r.solved > best.solved ? { category: r.category, solved: r.solved } : best),
    { category: 'web', solved: 0 },
  )

  const focusMin = Math.max(0, Math.round(data.focusMinutes7d))
  const focusDiff = focusMin - Math.max(0, Math.round(data.focusPrevMinutes7d))
  const focusDiffStr = `${focusDiff >= 0 ? '+' : '-'}${dur(Math.abs(focusDiff))}`
  const byCourseMin = new Map<string, number>()
  for (const b of data.focusBlocks) {
    const diff = Math.round((Date.parse(b.endedAt) - Date.parse(b.startedAt)) / 60_000)
    const mins = Math.max(1, Number.isFinite(diff) && diff > 0 ? diff : b.plannedMinutes)
    const label = b.courseCode || 'No course'
    byCourseMin.set(label, (byCourseMin.get(label) ?? 0) + mins)
  }
  let topCourse: [string, number] | null = null
  for (const entry of byCourseMin.entries()) {
    if (!topCourse || entry[1] > topCourse[1]) topCourse = entry
  }

  const earned = data.careerItems.filter((i) => i.progress?.status === 'earned').length
  const inProgress = data.careerItems.filter((i) => i.progress?.status === 'in-progress').length
  const planned = data.careerItems.filter((i) => i.progress?.status === 'planned').length
  const activeLines = new Set(data.careerItems.map((i) => i.item.track)).size || 4

  const semWeek = semesterWeek(data.semester, now)
  const semName = data.semester?.name?.trim() || SEMESTER_NAME

  const partNotes: Record<PosterPart, string> = {
    week: formatWeekSpan(monKey, sunKey, false),
    piles: '1, 2, 4, 8 and 16 days',
    coming: 'next 14 days',
    belt: `day ${Math.min(BELT_GOAL, streak)} of ${BELT_GOAL}`,
    rack: `${solved} ${solved === 1 ? 'solve' : 'solves'}`,
    city: dur(focusMin),
    map: `${activeLines} ${activeLines === 1 ? 'line' : 'lines'}`,
  }

  switch (kind) {
    case 'semester':
      return {
        kind,
        name: 'Everything',
        head: semWeek ? `Week ${semWeek.week} of ${semWeek.total},\nstill standing.` : `${semName},\nso far.`,
        sub: semWeek ? `${semName}. Week ${semWeek.week} of ${semWeek.total}.` : `${semName}. Everything on one page.`,
        stats: [
          [classHoursStr, 'of class a week'],
          [String(cardsTotal), 'cards kept'],
          [String(solved), 'challenges solved'],
          [String(earned), earned === 1 ? 'certificate' : 'certificates'],
        ],
        parts: ['week', 'piles', 'belt', 'map'],
        partNotes,
      }
    case 'calendar':
      return {
        kind,
        name: 'Week',
        head: `${formatHoursWord(classHours)} of class,\n${dur(focusMin)} of focus.`,
        sub: formatWeekSpan(monKey, sunKey, true),
        stats: [
          [classHoursStr, 'in class'],
          [dur(focusMin), 'of focus'],
          [String(dueCount), dueCount === 1 ? 'deadline' : 'deadlines'],
          [String(examCount), examCount === 1 ? 'exam' : 'exams'],
        ],
        parts: ['week'],
        partNotes,
      }
    case 'review':
      return {
        kind,
        name: 'Review',
        head: `${cardsTotal} ${cardsTotal === 1 ? 'card' : 'cards'}.\n${lastBox} of them for good.`,
        sub: 'Each sheet is three cards. Further right means better known.',
        stats: [
          [String(cardsTotal), cardsTotal === 1 ? 'card' : 'cards'],
          [String(lastBox), 'in the last box'],
          [String(dueToday), 'due today'],
          [String(comingTotal), 'next 14 days'],
        ],
        parts: ['piles', 'coming'],
        partNotes,
      }
    case 'dojo': {
      const rem = Math.max(0, BELT_GOAL - streak)
      return {
        kind,
        name: 'Dojo',
        head: `${streak} ${streak === 1 ? 'day' : 'days'}\non the mat.`,
        sub: rem > 0 ? `${rem} more ${rem === 1 ? 'day' : 'days'} and the belt changes. Longer plaques fought back.` : 'Belt goal reached. Longer plaques fought back.',
        stats: [
          [String(streak), 'days in a row'],
          [String(solved), 'solved'],
          [String(topRung.solved), `in ${DOJO_LABELS[topRung.category]}`],
          [String(hard), 'at level 5'],
        ],
        parts: ['belt', 'rack'],
        partNotes,
      }
    }
    case 'focus':
      return {
        kind,
        name: 'Focus',
        head: `${dur(focusMin)}.\nOne thing at a time.`,
        sub: 'Every building is a block of focus. Every lit window is a minute.',
        stats: [
          [dur(focusMin), 'in seven days'],
          [String(data.focusBlocks.length), data.focusBlocks.length === 1 ? 'block' : 'blocks'],
          [topCourse ? dur(topCourse[1]) : '0 m', topCourse ? `on ${topCourse[0]}` : 'top course'],
          [focusDiffStr, 'on the week before'],
        ],
        parts: ['city'],
        partNotes,
      }
    case 'career':
      return {
        kind,
        name: 'Career',
        head: `${earned} ${earned === 1 ? 'stop' : 'stops'} done,\n${inProgress} ${inProgress === 1 ? 'train' : 'trains'} moving.`,
        sub: `${activeLines} ${activeLines === 1 ? 'line' : 'lines'}. A solid stop is a certificate earned.`,
        stats: [
          [String(earned), 'earned'],
          [String(inProgress), 'in progress'],
          [String(planned), 'planned'],
          [String(activeLines), activeLines === 1 ? 'line' : 'lines'],
        ],
        parts: ['map'],
        partNotes,
      }
  }
}

export function usePosterData() {
  const [now] = useState(() => new Date())
  const range7 = useMemo(() => last7Range(now), [now])
  const prevRange7 = useMemo(() => prev7Range(now), [now])

  const schedule = useClassSchedule()
  const tasks = useTasks()
  const semester = useSemester()
  const reviewStats = useReviewStats()
  const dojoStats = useDojoStats()
  const focus7 = useFocusStats(range7)
  const focusPrev7 = useFocusStats(prevRange7)
  const career = useCareerItems({})
  const focusSessions = useQuery({
    queryKey: [...focusKey, 'sessions', range7],
    queryFn: () => api<FocusSessionDto[]>(`/focus${queryString(range7)}`),
  })

  const data = useMemo<PosterData>(
    () => ({
      schedule: schedule.data ?? [],
      tasks: tasks.data ?? [],
      semester: semester.data,
      reviewStats: reviewStats.data,
      dojoStats: dojoStats.data,
      focusMinutes7d: focus7.data?.totalMinutes ?? 0,
      focusPrevMinutes7d: focusPrev7.data?.totalMinutes ?? 0,
      focusBlocks: focusSessions.data ?? [],
      careerItems: career.data ?? [],
      now,
    }),
    [schedule.data, tasks.data, semester.data, reviewStats.data, dojoStats.data, focus7.data, focusPrev7.data, focusSessions.data, career.data, now],
  )

  const viz = useMemo(() => buildPosterVizData(data), [data])

  return {
    data,
    viz,
    isPending:
      schedule.isPending ||
      tasks.isPending ||
      reviewStats.isPending ||
      dojoStats.isPending ||
      focus7.isPending ||
      focusSessions.isPending ||
      career.isPending,
  }
}
