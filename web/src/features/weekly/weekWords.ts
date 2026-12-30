import { numberWord } from '../../lib/words'

const DAY = 86_400_000
const word = (n: number) => (n === 0 ? 'Nothing' : numberWord(n))

/** The two lines of the big heading. */
export const heroLines = (finished: number, slipped: number): [string, string] => [`${word(finished)} finished,`, `${word(slipped).toLowerCase()} slipped.`]

export const moveWords = (n: number) => (n === 1 ? 'Move it to today' : n === 2 ? 'Move both to today' : `Move all ${n} to today`)

/** "week 7 of 20", or null outside the semester. `monday` and the dates are "yyyy-MM-dd". */
export function weekNumber(monday: string, { startDate, endDate }: { startDate: string | null; endDate: string | null }): string | null {
  if (!startDate || !endDate) return null
  const mondayOf = (date: string) => {
    const at = Date.parse(date)
    return at - ((new Date(at).getUTCDay() + 6) % 7) * DAY
  }
  const week = (at: number) => Math.round((at - mondayOf(startDate)) / (7 * DAY)) + 1
  const n = week(Date.parse(monday))
  const total = week(mondayOf(endDate))
  return n >= 1 && n <= total ? `week ${n} of ${total}` : null
}
