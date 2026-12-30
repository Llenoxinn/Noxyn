import { api, queryString } from '../../api/client'
import type { Note, NoteSummary } from '../../api/types'
import { appendBlock } from './lib'

/**
 * Adds lines to the course's open note: the one last written in. A course with no note yet gets one named after the
 * file. Returns the note.
 */
export async function addToNote(courseCode: string, fileName: string, block: string): Promise<Note> {
  const [latest] = await api<NoteSummary[]>(`/notes${queryString({ courseCode })}`)
  if (!latest) return api<Note>('/notes', { method: 'POST', body: { courseCode, title: fileName, body: appendBlock('', block), tags: [] } })
  const note = await api<Note>(`/notes/${latest.id}`)
  return api<Note>(`/notes/${note.id}`, { method: 'PUT', body: { courseCode: note.courseCode, title: note.title, body: appendBlock(note.body, block), tags: note.tags } })
}
