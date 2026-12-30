import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ApiError } from '../../api/client'
import { useCourses, useCreateNote, useNote, useNotes } from '../../api/hooks'
import { Button, Dialog, Select, useToast } from '../../components/ui'
import { formatManila, manilaDateKey, startOfManilaDay } from '../../lib/dates'
import { Sound } from '../../lib/sound'
import { Loading } from '../../nx/icons'
import { CourseMark } from '../../nx/Mark'
import { State } from '../../nx/State'
import { MakeACard } from './MakeACard'
import { MarkdownView } from './MarkdownView'
import { NoteEditor } from './NoteEditor'
import { parseCards } from './parseCards'
import { SourceStack } from './SourceStack'
import type { WikiLinkOptions } from './wikiLinkContext'

function shortRel(iso: string, now = new Date()): string {
  const then = new Date(iso)
  const diffMs = Math.max(0, now.getTime() - then.getTime())
  const mins = Math.floor(diffMs / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24 && manilaDateKey(then) === manilaDateKey(now)) return `${hours} h ago`
  const dayDiff = Math.round((startOfManilaDay(now).getTime() - startOfManilaDay(then).getTime()) / 86_400_000)
  if (dayDiff === 0) return `${Math.max(1, hours)} h ago`
  if (dayDiff === 1) return 'yesterday'
  if (dayDiff > 1 && dayDiff < 7) return formatManila(then, 'EEE')
  return formatManila(then, 'd MMM')
}

/** Three-column Study workspace: notes rail, Markdown reader or editor, sources stack and card maker. */
export function NotesWorkspace({ initialNoteId }: { initialNoteId?: number }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { toast } = useToast()

  const courses = useCourses()
  const notes = useNotes()
  const create = useCreateNote()

  const editParam = params.get('edit') === '1'
  const [pickedId, setPickedId] = useState<number | undefined>(initialNoteId)
  const [editing, setEditing] = useState(editParam)
  const [flipped, setFlipped] = useState(false)
  const [pick, setPick] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [prevInitialId, setPrevInitialId] = useState(initialNoteId)
  const [prevEditParam, setPrevEditParam] = useState(editParam)

  if (prevInitialId !== initialNoteId) {
    setPrevInitialId(initialNoteId)
    setPickedId(initialNoteId)
    setEditing(editParam)
    setFlipped(false)
  } else if (prevEditParam !== editParam) {
    setPrevEditParam(editParam)
    setEditing(editParam)
  }

  const notesList = useMemo(() => notes.data ?? [], [notes.data])
  const coursesList = useMemo(() => courses.data ?? [], [courses.data])
  const selectedId = pickedId ?? notesList[0]?.id
  const note = useNote(selectedId)

  const dialogOpen = params.has('new')

  function openNewDialog() {
    setCreateError(null)
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.set('new', '1')
      return next
    })
  }

  function closeDialog() {
    setCreateError(null)
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.delete('new')
      return next
    })
  }

  function createNote() {
    const code = pick || coursesList[0]?.code
    if (!code) return
    setCreateError(null)
    create.mutate(
      { courseCode: code, title: 'Untitled note', body: '', tags: [] },
      {
        onSuccess: (created) => {
          setPickedId(created.id)
          setEditing(true)
          setFlipped(false)
          navigate(`/notes/${created.id}?edit=1`)
        },
        onError: () => setCreateError('Could not create the note. Check that the API is running.'),
      },
    )
  }

  const activeNote = note.data?.courseCode ? note.data : undefined
  const activeCourseCode = activeNote?.courseCode ?? coursesList[0]?.code ?? ''

  const wikiLinks = useMemo<WikiLinkOptions>(
    () => ({
      notes: notesList,
      onCreate: (title) =>
        create.mutate(
          { courseCode: activeCourseCode, title, body: '', tags: [] },
          {
            onSuccess: (created) => {
              setPickedId(created.id)
              setEditing(false)
              setFlipped(false)
              navigate(`/notes/${created.id}`)
            },
            onError: () => toast({ message: 'That did not save', tone: 'danger' }),
          },
        ),
    }),
    [notesList, create, activeCourseCode, navigate, toast],
  )

  const cards = useMemo(() => parseCards(activeNote?.body ?? ''), [activeNote?.body])

  const newNoteDialog = (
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
          <Button variant="primary" onClick={createNote} loading={create.isPending} disabled={coursesList.length === 0}>
            Create note
          </Button>
        </>
      }
    >
      <Select label="Course" value={pick || coursesList[0]?.code || ''} onChange={(e) => setPick(e.target.value)} error={createError}>
        {coursesList.map((c) => (
          <option key={c.code} value={c.code}>
            {c.code}
            {c.title ? ` · ${c.title}` : ''}
          </option>
        ))}
      </Select>
    </Dialog>
  )

  if (initialNoteId !== undefined && note.error instanceof ApiError && note.error.status === 404) {
    return <State kind={404} />
  }
  if (notes.isError || note.isError) {
    return (
      <State
        kind="asleep"
        on={[
          () => {
            void notes.refetch()
            if (selectedId !== undefined) void note.refetch()
          },
        ]}
      />
    )
  }
  if (notes.isLoading) {
    return <Loading />
  }
  if (notes.data && notes.data.length === 0 && initialNoteId === undefined) {
    return (
      <>
        <State kind="notes" on={[openNewDialog]} />
        {newNoteDialog}
      </>
    )
  }

  const courseSlug = activeNote ? activeNote.courseCode.toLowerCase().replace(/\s+/g, '-') : ''

  function toggleEdit() {
    if (editing) {
      setEditing(false)
      if (params.has('edit')) {
        setParams(
          (p) => {
            const next = new URLSearchParams(p)
            next.delete('edit')
            return next
          },
          { replace: true },
        )
      }
    } else {
      setEditing(true)
    }
  }

  return (
    <>
      <div className="notes">
        <nav aria-label="Notes">
          {notesList.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-current={x.id === selectedId ? 'true' : undefined}
              onClick={() => {
                setPickedId(x.id)
                setEditing(false)
                setFlipped(false)
                Sound.play('flip')
                navigate(`/notes/${x.id}`)
              }}
            >
              <CourseMark code={x.courseCode} size={21} />
              <span>
                <b>{x.title}</b>
                <small>{x.excerpt}</small>
              </span>
              <em>{shortRel(x.updatedAt)}</em>
            </button>
          ))}
        </nav>

        <article>
          {!activeNote ? (
            <Loading />
          ) : (
            <>
              <p className="path">
                <span>{courseSlug}/</span>
                <span className="grow" />
                <button type="button" className="lnk" onClick={toggleEdit}>
                  {editing ? 'Done editing' : 'Edit'}
                </button>
                <button type="button" className="lnk" onClick={openNewDialog}>
                  New note
                </button>
              </p>

              {activeNote.cardProblems && activeNote.cardProblems.length > 0 && (
                <div className="note-problems" role="status">
                  <b>
                    {activeNote.cardProblems.length === 1
                      ? '1 review block could not be read'
                      : `${activeNote.cardProblems.length} review blocks could not be read`}
                  </b>
                  <ul>
                    {activeNote.cardProblems.map((p, i) => (
                      <li key={`${p.line}-${i}`}>
                        Line {p.line}: {p.problem}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {editing ? (
                <NoteEditor key={activeNote.id} note={activeNote} courses={coursesList} notes={notesList} />
              ) : (
                <>
                  <h1>{activeNote.title}</h1>
                  <MarkdownView source={activeNote.body} wikiLinks={wikiLinks} />
                  {cards.length > 0 && (
                    <button
                      type="button"
                      className={flipped ? 'flipc on' : 'flipc'}
                      aria-pressed={flipped}
                      onClick={() => {
                        setFlipped((v) => !v)
                        Sound.play('flip')
                      }}
                    >
                      <span className="f">
                        <small>
                          {cards.length} {cards.length === 1 ? 'card' : 'cards'} in this note
                        </small>
                        <b>{cards[0].question}</b>
                        <i>
                          <CourseMark code={activeNote.courseCode} size={42} />
                        </i>
                      </span>
                      <span className="b">
                        <b>{cards[0].answer}</b>
                        <small>tap to turn it back</small>
                      </span>
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </article>

        <aside>
          {activeNote && (
            <>
              <SourceStack note={activeNote} />
              <MakeACard note={activeNote} disabled={editing} />
            </>
          )}
        </aside>
      </div>
      {newNoteDialog}
    </>
  )
}
