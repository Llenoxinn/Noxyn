import { useMemo } from 'react'
import { useNavigate } from 'react-router'
import { useNotes } from '../../api/hooks'
import { useRegisterCommands } from '../../shell/commandsRegistry'
import type { Command } from '../../shell/commandsRegistry'

/** Registers "New note" and "Open note: <title>" for the command palette while the caller is mounted. */
export function useNoteCommands() {
  const navigate = useNavigate()
  const notes = useNotes({})
  const commands = useMemo<Command[]>(
    () => [
      { id: 'note:new', label: 'New note', group: 'Create', keywords: ['create', 'add', 'notes'], run: () => navigate('/notes?new=1') },
      ...(Array.isArray(notes.data) ? notes.data : []).map<Command>((note) => ({
        id: `note:${note.id}`,
        label: `Open note: ${note.title}`,
        group: 'Notes',
        keywords: [note.courseCode, ...note.tags],
        run: () => navigate(`/notes/${note.id}`),
      })),
    ],
    [notes.data, navigate],
  )
  useRegisterCommands(commands)
}
