import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { useNotes, useSemesterCourses, useTasks } from '../api/hooks'
import { SearchIcon } from '../nx/icons'
import { CourseMark } from '../nx/Mark'
import { useCommandList } from './commandsRegistry'
import type { Command } from './commandsRegistry'

interface Item {
  key: string
  label: string
  kind: 'place' | 'do' | 'course' | 'task' | 'note'
  to?: string
  code?: string | null
  /** Extra words that should match. */
  words?: string[]
  run?: () => void
}

const PLACES: Item[] = [
  ['Today', '/'], ['Tasks', '/tasks'], ['Calendar', '/calendar'], ['Study', '/notes'], ['Dojo', '/dojo'], ['Review', '/review'], ['Focus', '/focus'],
  ['Files', '/files'], ['Career', '/dojo/career'], ['Apps', '/apps'], ['Settings', '/settings'], ['Exam mode', '/exam'], ['Weekly review', '/weekly'],
].map(([label, to]): Item => ({ key: `place:${to}`, label, kind: 'place', to }))

const POSTER: Item = { key: 'poster', label: 'Make a poster', kind: 'do', to: '/poster' }

/** Closes after the dialog has faded out (noxyn.css). */
const FADE_MS = 250

/** The prototype's search(): a dialog with one field over places, courses, tasks, notes and commands. */
export function Search({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  /** Closed, but still fading out: the contents stay until it ends. */
  const [fading, setFading] = useState(false)
  const [session, setSession] = useState(0)
  const [was, setWas] = useState(open)
  if (was !== open) {
    setWas(open)
    setFading(!open)
    if (open) setSession(session + 1)
  }

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open) {
      // showModal is missing in jsdom.
      if (!dialog.open) {
        if (dialog.showModal) dialog.showModal()
        else dialog.setAttribute('open', '')
      }
      dialog.querySelector('input')?.focus()
      return
    }
    if (dialog.open) {
      if (dialog.close) dialog.close()
      else dialog.removeAttribute('open')
    }
  }, [open, session])

  // Only after a close: a timer on the first render left an update behind that emptied the first search.
  useEffect(() => {
    if (!fading) return
    const timer = window.setTimeout(() => setFading(false), FADE_MS)
    return () => window.clearTimeout(timer)
  }, [fading])

  return (
    <dialog
      id="dlg"
      ref={ref}
      aria-label="Search"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onClose()
        }
      }}
    >
      {(open || fading) && <Find key={session} onClose={onClose} />}
    </dialog>
  )
}

function Find({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const getCommands = useCommandList()
  const [commands] = useState<Command[]>(getCommands)
  const courses = useSemesterCourses()
  const tasks = useTasks({ status: 'open' })
  const notes = useNotes({})
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => input.current?.focus(), [])

  const all = <T,>(data: T[] | undefined) => (Array.isArray(data) ? data : [])
  const items: Item[] = [
    ...PLACES,
    POSTER,
    ...all(courses.data).map((c): Item => ({ key: `course:${c.code}`, label: `${c.code} ${c.title}`, kind: 'course', code: c.code, to: `/courses/${encodeURIComponent(c.code)}` })),
    ...all(tasks.data).map((t): Item => ({ key: `task:${t.id}`, label: t.title, kind: 'task', code: t.courseCode, to: '/tasks' })),
    ...all(notes.data).map((n): Item => ({ key: `note:${n.id}`, label: n.title, kind: 'note', code: n.courseCode, words: n.tags, to: `/notes/${n.id}` })),
    // "Open note: ..." commands would list every note twice.
    ...commands.filter((c) => !/^note:\d+$/.test(c.id)).map((c): Item => ({ key: `do:${c.id}`, label: c.label, kind: 'do', words: c.keywords, run: c.run })),
  ]
  const q = query.trim().toLowerCase()
  const found = items.filter((i) => [i.label, i.code ?? '', ...(i.words ?? [])].join(' ').toLowerCase().includes(q)).slice(0, 8)
  const current = Math.min(active, Math.max(found.length - 1, 0))

  function choose(event: MouseEvent, item: Item) {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    onClose()
    if (item.run) item.run()
    else if (item.to) navigate(item.to)
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault()
      list.current?.querySelectorAll('a')[current]?.click()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (found.length) setActive((current + (event.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length)
    }
  }

  return (
    <div className="find">
      <label>
        <SearchIcon />
        <input
          ref={input}
          id="q"
          className="bigin"
          placeholder="Find anything"
          autoComplete="off"
          aria-label="Search"
          role="combobox"
          aria-expanded="true"
          aria-controls="qr"
          aria-autocomplete="list"
          aria-activedescendant={found.length ? `qr-${current}` : undefined}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
        />
      </label>
      <ul id="qr" ref={list} role="listbox" aria-label="Results">
        {found.map((item, n) => (
          <li key={item.key} role="none">
            <a id={`qr-${n}`} role="option" aria-selected={n === current} href={item.to ?? '#'} className={n === current ? 'on' : ''} onClick={(e) => choose(e, item)}>
              {item.code ? <CourseMark code={item.code} size={21} /> : <i />}
              <b>{item.label}</b>
              <small>{item.kind}</small>
            </a>
          </li>
        ))}
        {!found.length && (
          <li className="none" role="option" aria-selected="false" aria-disabled="true">
            <b>{`No sign of “${q}”.`}</b>
            <small>Three letters are enough. Search looks through tasks, notes, files and cards.</small>
          </li>
        )}
      </ul>
    </div>
  )
}
