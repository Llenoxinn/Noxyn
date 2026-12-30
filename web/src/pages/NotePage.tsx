import { useParams } from 'react-router'
import { NotesWorkspace } from '../features/notes/NotesWorkspace'
import { State } from '../nx/State'

/** Study note workspace route (`/notes/:id`). */
export function NotePage() {
  const { id } = useParams()
  const noteId = id !== undefined && /^\d+$/.test(id) ? Number(id) : undefined
  if (noteId === undefined) return <State kind={404} />
  return <NotesWorkspace initialNoteId={noteId} />
}
