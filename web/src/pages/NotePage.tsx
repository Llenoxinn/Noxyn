import { Link, useParams } from 'react-router'
import { ArrowLeft, NotebookText } from 'lucide-react'
import { useCourses, useNote, useNotes } from '../api/hooks'
import { ApiError } from '../api/client'
import { PageHeader } from '../components/PageHeader'
import { Button, EmptyState, Skeleton } from '../components/ui'
import { BacklinksPanel } from '../features/notes/BacklinksPanel'
import { NoteEditor } from '../features/notes/NoteEditor'

export function NotePage() {
  const { id } = useParams()
  const noteId = id !== undefined && /^\d+$/.test(id) ? Number(id) : undefined
  const note = useNote(noteId)
  const courses = useCourses()
  const allNotes = useNotes()

  const back = (
    <Link to="/notes">
      <Button variant="ghost" icon={<ArrowLeft size={16} />} tabIndex={-1}>
        All notes
      </Button>
    </Link>
  )

  if (noteId === undefined || (note.error instanceof ApiError && note.error.status === 404)) {
    return (
      <>
        <PageHeader title="Note" actions={back} />
        <EmptyState icon={<NotebookText size={22} />} title="Note not found" description="It may have been deleted." />
      </>
    )
  }
  if (note.isError) {
    return (
      <>
        <PageHeader title="Note" actions={back} />
        <EmptyState title="Could not load the note" description="Check that the API is running, then try again." action={<Button onClick={() => note.refetch()}>Retry</Button>} />
      </>
    )
  }
  if (!note.data) {
    return (
      <>
        <PageHeader title="Note" actions={back} />
        <Skeleton height="2.5rem" />
        <div style={{ height: 'var(--space-4)' }} />
        <Skeleton height="50vh" />
      </>
    )
  }

  return (
    <>
      <PageHeader title="Note" actions={back} />
      <NoteEditor key={note.data.id} note={note.data} courses={courses.data ?? []} notes={allNotes.data ?? []} />
      <BacklinksPanel key={`links-${note.data.id}`} noteId={note.data.id} />
    </>
  )
}
