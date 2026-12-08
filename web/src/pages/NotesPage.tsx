import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { formatDistanceToNowStrict } from 'date-fns'
import { NotebookText, Plus, Search } from 'lucide-react'
import { useCourses, useCreateNote, useNotes } from '../api/hooks'
import { PageHeader } from '../components/PageHeader'
import { Badge, Button, CourseDot, Dialog, EmptyState, Input, Select, Skeleton } from '../components/ui'
import { useNoteCommands } from '../features/notes/useNoteCommands'
import '../features/notes/notes.css'

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), ms)
    return () => window.clearTimeout(timer)
  }, [value, ms])
  return debounced
}

export function NotesPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const courses = useCourses()
  const create = useCreateNote()
  const [courseCode, setCourseCode] = useState<string | undefined>()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim(), 250)
  const notes = useNotes({ courseCode, q: q || undefined })
  const [pick, setPick] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  useNoteCommands()

  const dialogOpen = params.has('new')
  const filtered = courseCode !== undefined || q !== ''
  const codes = courses.data ?? []

  function closeDialog() {
    setCreateError(null)
    setParams((p) => {
      p.delete('new')
      return p
    })
  }

  function createNote() {
    const code = pick || courseCode || codes[0]?.code
    if (!code) return
    setCreateError(null)
    create.mutate(
      { courseCode: code, title: 'Untitled note', body: '', tags: [] },
      {
        onSuccess: (note) => navigate(`/notes/${note.id}`),
        onError: () => setCreateError('Could not create the note. Check that the API is running.'),
      },
    )
  }

  const newButton = (
    <Button variant="primary" icon={<Plus size={16} />} onClick={() => setParams({ new: '1' })}>
      New note
    </Button>
  )

  return (
    <>
      <PageHeader title="Notes" subtitle="Reviewer notes per course" actions={newButton} />

      <div className="notes-tools">
        <Input
          label="Search notes"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Title or body"
          autoComplete="off"
        />
        <div className="notes-chips" role="group" aria-label="Filter by course">
          <button type="button" className="notes-chip" aria-pressed={courseCode === undefined} onClick={() => setCourseCode(undefined)}>
            All courses
          </button>
          {codes.map((c) => (
            <button
              key={c.code}
              type="button"
              className="notes-chip"
              aria-pressed={courseCode === c.code}
              onClick={() => setCourseCode(courseCode === c.code ? undefined : c.code)}
            >
              <CourseDot code={c.code} />
              {c.code}
            </button>
          ))}
        </div>
      </div>

      {notes.isLoading ? (
        <ul className="notes-grid" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <li key={i}>
              <Skeleton height="8rem" />
            </li>
          ))}
        </ul>
      ) : notes.isError ? (
        <EmptyState title="Could not load notes" description="Check that the API is running, then try again." action={<Button onClick={() => notes.refetch()}>Retry</Button>} />
      ) : notes.data && notes.data.length > 0 ? (
        <ul className="notes-grid">
          {notes.data.map((note) => (
            <li key={note.id}>
              <Link to={`/notes/${note.id}`} className="note-card">
                <span className="note-card__course">
                  <CourseDot code={note.courseCode} />
                  {note.courseCode}
                </span>
                <span className="note-card__title">{note.title}</span>
                {note.excerpt && <span className="note-card__excerpt">{note.excerpt}</span>}
                <span className="note-card__foot">
                  {note.tags.length > 0 && (
                    <span className="note-card__tags">
                      {note.tags.map((t) => (
                        <Badge key={t}>{t}</Badge>
                      ))}
                    </span>
                  )}
                  <span>Updated {formatDistanceToNowStrict(new Date(note.updatedAt), { addSuffix: true })}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : filtered ? (
        <EmptyState
          icon={<Search size={22} />}
          title="No notes match"
          description="Try another search or course."
          action={
            <Button
              onClick={() => {
                setSearch('')
                setCourseCode(undefined)
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <EmptyState icon={<NotebookText size={22} />} title="No notes yet" description="Write your first reviewer note. Markdown, math and diagrams work." action={newButton} />
      )}

      <Dialog
        open={dialogOpen}
        onClose={closeDialog}
        title="New note"
        description="Pick the course this note belongs to."
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>
              Cancel
            </Button>
            <Button variant="primary" onClick={createNote} loading={create.isPending} disabled={codes.length === 0}>
              Create note
            </Button>
          </>
        }
      >
        <Select label="Course" value={pick || courseCode || codes[0]?.code || ''} onChange={(e) => setPick(e.target.value)} error={createError}>
          {codes.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code}
              {c.title ? ` · ${c.title}` : ''}
            </option>
          ))}
        </Select>
      </Dialog>
    </>
  )
}
