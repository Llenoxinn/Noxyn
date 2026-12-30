import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'
import { MANILA, manilaDateKey } from '../../lib/dates'
import type { StoredFile, SyllabusDate } from './api'

export const KINDS = ['pdf', 'pptx', 'ppt', 'docx', 'doc']
export const ACCEPT = KINDS.map((k) => `.${k}`).join(',')
const MAX_BYTES = 100 * 1024 * 1024

/** Why the API would refuse this file, so a large one is not sent only to be turned away. */
export function uploadProblem({ name, size }: { name: string; size: number }): string | null {
  if (!KINDS.includes(name.split('.').pop()!.toLowerCase())) return 'Noxyn keeps PDF, PowerPoint and Word files: .pdf, .pptx, .ppt, .docx or .doc.'
  return size > MAX_BYTES ? 'This file is larger than 100 MB.' : null
}

export function rowText({ pageCount: pages, currentPage: page }: StoredFile): { small: string; em: string } {
  const em = page === 0 ? 'Start' : pages !== null && page < pages ? 'Carry on' : 'Open'
  if (pages === null) return { small: page === 0 ? 'not opened yet' : 'opened', em }
  const all = `${pages} page${pages === 1 ? '' : 's'}`
  return { small: page === 0 ? `${all}, not opened yet` : page >= pages ? `${all}, read` : `page ${page} of ${pages}`, em }
}

/** How full the sheet is, in percent. */
export const progress = (f: StoredFile) => (f.pageCount ? (Math.min(f.currentPage, f.pageCount) / f.pageCount) * 100 : 0)

export function groupByWeek(files: StoredFile[], thisWeek: number | null): { title: string; files: StoredFile[] }[] {
  const weeks = [...new Set(files.map((f) => f.week))].sort((a, b) => (b ?? 0) - (a ?? 0))
  return weeks.map((week) => ({
    title: week === null ? 'No week' : week === thisWeek ? 'This week' : `Week ${week}`,
    files: files.filter((f) => f.week === week),
  }))
}

/** The six pages in the strip, the current one third where there is room. */
export function stripPages(page: number, pages: number): number[] {
  const first = Math.max(1, Math.min(page - 2, pages - 5))
  return Array.from({ length: Math.min(6, pages) }, (_, k) => k + first)
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/** A card as a note writes it. Each side is one line, because a blank line ends an answer. */
export const cardBlock = (question: string, answer: string) => `Q: ${oneLine(question)}\nA: ${oneLine(answer)}`

export function appendBlock(body: string, block: string): string {
  const before = body.replace(/\s+$/, '')
  return `${before ? `${before}\n\n` : ''}${block}\n`
}

const day = (date: string, pattern: string) => formatInTimeZone(`${date}T00:00:00Z`, 'UTC', pattern)

export const dateLine = (d: SyllabusDate) => `${d.title} ${day(d.date, 'EEE d MMM')}`

/** The last minute of that day in Manila. */
export const dueAtFor = (date: string) => fromZonedTime(`${date}T23:59:00`, MANILA).toISOString()

/** A date outside the semester is most likely from last year's syllabus. With no semester set, every date counts. */
export const inSemester = (date: string, semester: { startDate: string | null; endDate: string | null } | undefined) =>
  (!semester?.startDate || date >= semester.startDate) && (!semester?.endDate || date <= semester.endDate)

export function alreadyAdded(d: SyllabusDate, tasks: { title: string; dueAt: string | null }[]): boolean {
  return tasks.some((t) => t.title === d.title && t.dueAt !== null && manilaDateKey(t.dueAt) === d.date)
}
