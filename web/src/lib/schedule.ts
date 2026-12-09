import type { ScheduleSlot } from '../api/types'
import { toManila } from './dates'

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
  const todays = slots
    .filter((s) => s.dayOfWeek === day && minutesOf(s.endTime) > nowMin)
    .sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime))
  const slot = todays[0]
  if (!slot) return null
  const start = minutesOf(slot.startTime)
  return { slot, minutesUntil: Math.max(0, start - nowMin), ongoing: start <= nowMin }
}

export function formatCountdown(minutes: number): string {
  if (minutes < 60) return `in ${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `in ${h} h ${m} min` : `in ${h} h`
}
