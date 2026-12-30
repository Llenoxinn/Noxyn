import type { ScheduleSlot, Semester } from '../api/types'
import { manilaDateKey, toManila } from './dates'

/** Whether a class meets on this Manila date ("yyyy-MM-dd"), going by its first and last date. Weekday not checked. */
export function runsOn(slot: Pick<ScheduleSlot, 'startDate' | 'endDate'>, dateKey: string): boolean {
  return (!slot.startDate || slot.startDate <= dateKey) && (!slot.endDate || dateKey <= slot.endDate)
}

/** Fills each class's missing first and last date from the semester. A class's own dates win. */
export function withSemester(slots: ScheduleSlot[], semester: Semester | undefined): ScheduleSlot[] {
  return slots.map((s) => ({
    ...s,
    startDate: s.startDate ?? semester?.startDate ?? null,
    endDate: s.endDate ?? semester?.endDate ?? null,
  }))
}

export interface NextClass {
  slot: ScheduleSlot
  /** Minutes until the class starts; 0 while it is running. */
  minutesUntil: number
  ongoing: boolean
}

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** The class still to come (or running) today in Manila time, or null when the day's classes are over. */
export function nextClass(slots: ScheduleSlot[], now: Date | string | number = new Date()): NextClass | null {
  const wall = toManila(now)
  const day = wall.getDay()
  const nowMin = wall.getHours() * 60 + wall.getMinutes()
  const dateKey = manilaDateKey(now)
  const todays = slots
    .filter((s) => s.dayOfWeek === day && runsOn(s, dateKey) && minutesOf(s.endTime) > nowMin)
    .sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime))
  const slot = todays[0]
  if (!slot) return null
  const start = minutesOf(slot.startTime)
  return { slot, minutesUntil: Math.max(0, start - nowMin), ongoing: start <= nowMin }
}

/** Hours for display: at most two decimals, so an 80-minute class reads 1.33 and not 1.3333333333333333. */
export function roundHours(hours: number): number {
  return Math.round(hours * 100) / 100
}

export function formatCountdown(minutes: number): string {
  if (minutes < 60) return `in ${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `in ${h} h ${m} min` : `in ${h} h`
}
