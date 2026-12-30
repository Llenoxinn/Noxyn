import { useQueries } from '@tanstack/react-query'
import { api } from '../../api/client'
import { keys } from '../../api/hooks'
import type { Note, NoteSummary } from '../../api/types'
import { parseCards } from '../notes/parseCards'

/** How many cards each note holds, by note id. The list only has excerpts, so each body is read (and cached). */
export function useNoteCards(notes: NoteSummary[]): Map<number, number> {
  return useQueries({
    queries: notes.map((n) => ({ queryKey: [...keys.notes, 'detail', n.id], queryFn: () => api<Note>(`/notes/${n.id}`) })),
    combine: (results) =>
      new Map(results.flatMap((r) => (typeof r.data?.body === 'string' ? [[r.data.id, parseCards(r.data.body).length] as const] : []))),
  })
}
