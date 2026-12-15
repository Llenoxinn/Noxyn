import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ChangeEvent, KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { Trash2 } from 'lucide-react'
import { useCreateNote, useDeleteNote, useUpdateNote } from '../../api/hooks'
import { ApiError } from '../../api/client'
import type { Course, Note } from '../../api/types'
import { Button, Checkbox, Dialog, Input, SegmentedControl, Select, useToast } from '../../components/ui'
import { findWikiQuery, parseTags, relativeSaved, suggestTitles } from './editorUtils'
import { MarkdownView } from './MarkdownView'
import { PracticeButton } from './PracticeDialog'
import { useUnsavedGuard } from './useUnsavedGuard'
import type { WikiLinkOptions } from './wikiLinkContext'
import './notes.css'

type Mode = 'edit' | 'preview' | 'split'

const WIDE = '(min-width: 1024px)'

function useIsWide() {
  return useSyncExternalStore(
    (notify) => {
      const mq = window.matchMedia?.(WIDE)
      mq?.addEventListener('change', notify)
      return () => mq?.removeEventListener('change', notify)
    },
    () => window.matchMedia?.(WIDE).matches ?? false,
    () => false,
  )
}

interface Draft {
  title: string
  courseCode: string
  tags: string
  body: string
}

const toDraft = (note: Note): Draft => ({ title: note.title, courseCode: note.courseCode, tags: note.tags.join(', '), body: note.body })

/** Editor for one note. Mount with `key={note.id}` so state resets between notes. */
export function NoteEditor({ note, courses, notes = [] }: { note: Note; courses: Course[]; notes?: { id: number; title: string }[] }) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const update = useUpdateNote()
  const remove = useDeleteNote()
  const create = useCreateNote()
  const wide = useIsWide()

  const [draft, setDraft] = useState<Draft>(() => toDraft(note))
  const [saved, setSaved] = useState<Draft>(() => toDraft(note))
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('edit')
  const [review, setReview] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const escapedRef = useRef(false)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const listId = useId()
  const [suggest, setSuggest] = useState<{ start: number; query: string; active: number; dismissed?: boolean } | null>(null)

  const effectiveMode: Mode = mode === 'split' && !wide ? 'edit' : mode
  const dirty = draft.title !== saved.title || draft.courseCode !== saved.courseCode || draft.tags !== saved.tags || draft.body !== saved.body
  const previewBody = useDeferredValue(draft.body)

  useUnsavedGuard(dirty && !deleting)

  useEffect(() => {
    if (savedAt === null) return
    const timer = window.setInterval(() => setNow(Date.now()), 5000)
    return () => window.clearInterval(timer)
  }, [savedAt])

  const save = useCallback(() => {
    const title = draft.title.trim()
    if (!title) {
      setError('Give the note a title before saving.')
      return
    }
    if (update.isPending) return
    const sent = draft
    setError(null)
    update.mutate(
      { id: note.id, input: { courseCode: sent.courseCode, title, body: sent.body, tags: parseTags(sent.tags) } },
      {
        onSuccess: () => {
          setSaved(sent)
          setSavedAt(Date.now())
          setNow(Date.now())
        },
        onError: (e) => setError(e instanceof ApiError ? (Object.values(e.fieldErrors)[0] ?? e.message) : 'Could not save. Check that the API is running.'),
      },
    )
  }, [draft, note.id, update])

  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        saveRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const wikiLinks = useMemo<WikiLinkOptions>(
    () => ({
      notes,
      onCreate: (title) =>
        create.mutate(
          { courseCode: note.courseCode, title, body: '', tags: [] },
          {
            onSuccess: (created) => navigate(`/notes/${created.id}`),
            onError: () => setError('Could not create the note.'),
          },
        ),
    }),
    [notes, create, note.courseCode, navigate],
  )

  const suggestions = suggest && !suggest.dismissed ? suggestTitles(notes.map((n) => n.title), suggest.query, note.title) : []
  const listOpen = suggestions.length > 0
  const activeIndex = Math.min(suggest?.active ?? 0, Math.max(suggestions.length - 1, 0))

  function updateSuggest(el: HTMLTextAreaElement) {
    const found = findWikiQuery(el.value, el.selectionStart)
    setSuggest((prev) => (found ? { ...found, active: prev && prev.query === found.query ? prev.active : 0, dismissed: prev?.dismissed && prev.start === found.start && found.query.startsWith(prev.query) } : null))
  }

  function insertTitle(title: string) {
    const el = bodyRef.current
    if (!el || !suggest) return
    const caret = el.selectionStart
    const after = el.value.slice(caret).startsWith(']]') ? 2 : 0
    el.setRangeText(`${title}]]`, suggest.start, caret + after, 'end')
    setDraft((d) => ({ ...d, body: el.value }))
    setSuggest(null)
  }

  function onBodyKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (listOpen) {
      const move = (delta: number) => {
        event.preventDefault()
        setSuggest((s) => (s ? { ...s, active: (activeIndex + delta + suggestions.length) % suggestions.length } : s))
      }
      if (event.key === 'ArrowDown') return move(1)
      if (event.key === 'ArrowUp') return move(-1)
      if (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey)) {
        event.preventDefault()
        return insertTitle(suggestions[activeIndex])
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        return setSuggest((s) => (s ? { ...s, dismissed: true } : s))
      }
    }
    if (event.key === 'Escape') {
      escapedRef.current = true // lets the next Tab leave the field (no keyboard trap)
      return
    }
    if (event.key !== 'Tab' || event.shiftKey || escapedRef.current) {
      escapedRef.current = false
      return
    }
    event.preventDefault()
    const el = event.currentTarget
    el.setRangeText('  ', el.selectionStart, el.selectionEnd, 'end')
    setDraft((d) => ({ ...d, body: el.value }))
  }

  function onDelete() {
    setDeleting(true)
    remove.mutate(note.id, {
      onSuccess: () => {
        toast({ message: 'Note deleted' })
        navigate('/notes')
      },
      onError: () => {
        setDeleting(false)
        setConfirmDelete(false)
        setError('Could not delete the note.')
      },
    })
  }

  const field = (key: keyof Draft) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setDraft((d) => ({ ...d, [key]: e.target.value }))

  let status: { text: string; tone: '' | 'dirty' | 'error' }
  if (error) status = { text: error, tone: 'error' }
  else if (update.isPending) status = { text: 'Saving…', tone: '' }
  else if (dirty) status = { text: 'Unsaved changes', tone: 'dirty' }
  else if (savedAt) status = { text: `Saved · ${relativeSaved(savedAt, now)}`, tone: '' }
  else status = { text: 'Saved', tone: '' }

  const showEditor = effectiveMode !== 'preview'
  const showPreview = effectiveMode !== 'edit'
  const modes = [
    { value: 'edit' as const, label: 'Edit' },
    { value: 'preview' as const, label: 'Preview' },
    ...(wide ? [{ value: 'split' as const, label: 'Split' }] : []),
  ]

  return (
    <>
      <div className="note-meta">
        <Input label="Title" value={draft.title} onChange={field('title')} maxLength={200} />
        <Select label="Course" value={draft.courseCode} onChange={field('courseCode')}>
          {courses.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code}
            </option>
          ))}
          {!courses.some((c) => c.code === draft.courseCode) && <option value={draft.courseCode}>{draft.courseCode}</option>}
        </Select>
        <Input label="Tags" hint="Comma separated" value={draft.tags} onChange={field('tags')} />
      </div>

      <div className="note-bar">
        <SegmentedControl label="View" options={modes} value={effectiveMode} onChange={setMode} />
        {showPreview && <Checkbox label="Review mode" checked={review} onChange={(e) => setReview(e.target.checked)} />}
        <span className="note-bar__spacer" />
        <span className={`note-status${status.tone ? ` note-status--${status.tone}` : ''}`} role="status" aria-live="polite">
          {status.text}
        </span>
        <PracticeButton markdown={draft.body} />
        <Button variant="primary" onClick={save} loading={update.isPending} disabled={!dirty && !error}>
          Save
        </Button>
        <Button variant="ghost" icon={<Trash2 size={16} />} onClick={() => setConfirmDelete(true)}>
          Delete
        </Button>
      </div>

      <div className={`note-panes${effectiveMode === 'split' ? ' note-panes--split' : ''}`}>
        {showEditor && (
          <div>
            <div className="note-field">
              <textarea
                ref={bodyRef}
                className="note-textarea"
                aria-label="Note body (Markdown)"
                role="combobox"
                aria-autocomplete="list"
                aria-haspopup="listbox"
                aria-expanded={listOpen}
                aria-controls={listOpen ? listId : undefined}
                aria-activedescendant={listOpen ? `${listId}-${activeIndex}` : undefined}
                value={draft.body}
                onChange={(e) => {
                  setDraft((d) => ({ ...d, body: e.target.value }))
                  updateSuggest(e.target)
                }}
                onKeyDown={onBodyKeyDown}
                onKeyUp={(e) => {
                  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') updateSuggest(e.currentTarget)
                }}
                onClick={(e) => updateSuggest(e.currentTarget)}
                onBlur={() => setSuggest(null)}
                spellCheck
              />
              {listOpen && (
                <ul id={listId} role="listbox" aria-label="Linkable notes" className="note-suggest">
                  {suggestions.map((title, i) => (
                    <li
                      key={title}
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={i === activeIndex}
                      className="note-suggest__item"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertTitle(title)}
                    >
                      {title}
                    </li>
                  ))}
                </ul>
              )}
              <div className="sr-only" aria-live="polite">
                {listOpen ? `${suggestions.length} linkable ${suggestions.length === 1 ? 'note' : 'notes'}. Use up and down arrows, Enter to insert.` : ''}
              </div>
            </div>
            <p className="note-hint">Tab indents. Press Esc, then Tab, to leave the field. Ctrl+S saves. Type [[ to link a note.</p>
          </div>
        )}
        {showPreview && (
          <div className="note-preview">
            {previewBody.trim() ? <MarkdownView source={previewBody} review={review} wikiLinks={wikiLinks} /> : <p className="note-hint">Nothing to preview yet.</p>}
          </div>
        )}
      </div>

      <Dialog
        open={confirmDelete}
        onClose={() => !deleting && setConfirmDelete(false)}
        title="Delete this note?"
        description={`"${note.title}" will be removed permanently.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={onDelete} loading={deleting}>
              Delete note
            </Button>
          </>
        }
      >
        <p>This cannot be undone.</p>
      </Dialog>
    </>
  )
}
