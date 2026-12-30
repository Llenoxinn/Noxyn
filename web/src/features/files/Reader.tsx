import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api, ApiError } from '../../api/client'
import { keys } from '../../api/hooks'
import { useToast } from '../../components/ui'
import { calm } from '../../lib/calm'
import { Sound } from '../../lib/sound'
import { CourseMark } from '../../nx/Mark'
import { SecHead } from '../../nx/SecHead'
import type { ShelfCourse } from '../../pages/FilesPage'
import { errorText, filesKey, useHighlights, useSetPage } from './api'
import type { StoredFile } from './api'
import { cardBlock, stripPages } from './lib'
import { Maker } from './Maker'
import { Moved } from './Moved'
import type { FileActions } from './Moved'
import { addToNote } from './note'
import { Page } from './Page'
import type { Picked } from './Page'

const KIND_NAMES = { pdf: 'PDF', pptx: 'PowerPoint', ppt: 'PowerPoint', docx: 'Word', doc: 'Word' }

const Chevron = ({ next }: { next?: boolean }) => (
  <svg className="lu" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path d={next ? 'm9 18 6-6-6-6' : 'm15 18-6-6 6-6'} />
  </svg>
)

export function Reader({ file, course, onReplace, onTakeOff }: { file: StoredFile; course: ShelfCourse } & FileActions) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { toast } = useToast()
  const highlights = useHighlights(file.id)
  const setPage = useSetPage()
  const question = useRef<HTMLTextAreaElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState('')
  const [a, setA] = useState('')
  const [cards, setCards] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const picked = useRef<Picked | null>(null)
  const pages = file.pageCount ?? 0
  const readable = file.kind === 'pdf' && !file.missing
  const page = Math.min(Math.max(1, file.currentPage), Math.max(1, pages))
  const marks = highlights.data ?? []

  const onPick = useCallback((p: Picked | null) => {
    picked.current = p
  }, [])

  const { mutate: save } = setPage
  // Opening a PDF is reading its first page.
  useEffect(() => {
    if (readable && file.currentPage === 0 && pages > 0) save({ id: file.id, page: 1 })
  }, [readable, file.id, file.currentPage, pages, save])

  useEffect(() => {
    picked.current = null
  }, [page])

  function turn(to: number) {
    const next = Math.min(Math.max(1, to), Math.max(1, pages))
    Sound.play('flip')
    if (next !== page) save({ id: file.id, page: next })
  }

  const fail = (e: unknown) => toast({ tone: 'danger', message: errorText(e) })

  async function openOutside() {
    try {
      await api(`/files/${file.id}/open`, { method: 'POST' })
      if (file.kind !== 'pdf' && file.currentPage === 0) save({ id: file.id, page: 1 })
    } catch (e) {
      fail(e)
      if (e instanceof ApiError && e.status === 410) await qc.invalidateQueries({ queryKey: filesKey })
    }
  }

  const needWords = () => toast({ tone: 'danger', message: 'Select some words on the page first.' })
  const refreshHighlights = () => qc.invalidateQueries({ queryKey: ['highlights', file.id] })

  async function highlight() {
    if (!picked.current?.position.length) return needWords()
    try {
      const made = await api<{ id: number }>(`/files/${file.id}/highlights`, { method: 'POST', body: { page, ...picked.current, text: picked.current.text.slice(0, 2000) } })
      picked.current = null
      document.getSelection()?.removeAllRanges()
      await refreshHighlights()
      toast({
        message: 'Highlighted',
        sub: 'Saved with this file, not inside it.',
        action: {
          label: 'Undo',
          onClick: () => {
            api(`/files/${file.id}/highlights/${made.id}`, { method: 'DELETE' }).catch(fail).finally(refreshHighlights)
          },
        },
      })
    } catch (e) {
      fail(e)
    }
  }

  function makeCard() {
    if (picked.current) setA(picked.current.text.replace(/\s+/g, ' '))
    question.current?.focus()
    Sound.play('flip')
  }

  const intoNote = async (block: string) => {
    const note = await addToNote(file.courseCode, file.name, block)
    await Promise.all([qc.invalidateQueries({ queryKey: keys.notes }), qc.invalidateQueries({ queryKey: keys.review })])
    return note
  }

  async function askInNote() {
    const quote = picked.current ? `> ${picked.current.text.replace(/\s+/g, ' ')}\n> ${file.name}, page ${page}` : `> ${file.name}, page ${page}`
    try {
      const note = await intoNote(quote)
      void navigate(`/notes/${note.id}`)
    } catch (e) {
      fail(e)
    }
  }

  async function keep() {
    if (busy) return
    if (!q.trim() || !a.trim()) {
      Sound.play('no')
      return void toast({ message: 'A card needs both sides.' })
    }
    setBusy(true)
    try {
      const note = await intoNote(cardBlock(q, a))
      Sound.play('flip')
      if (!calm()) {
        card.current?.animate?.([{ transform: 'none' }, { transform: 'translateY(-6px) rotate(-2deg)', offset: 0.3 }, { transform: 'translate(-60px,60px) rotate(-8deg) scale(.4)', opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.5,0,.8,.5)' })
      }
      setCards((all) => [...all, q.trim()])
      setQ('')
      setA('')
      toast({ message: 'In box 1. Due today.', sub: note.title })
    } catch (e) {
      fail(e)
    }
    setBusy(false)
  }

  const header = (
    <header>
      <Link className="ib2" to={`/files/${course.token}`} aria-label="Back to the shelf">
        <Chevron />
      </Link>
      <CourseMark code={file.courseCode} size={21} />
      <b>{file.name}</b>
      <span className="grow" />
      {readable && pages > 0 && (
        <div className="step">
          <button type="button" className="ib2" aria-label="Page before" onClick={() => turn(page - 1)}>
            <Chevron />
          </button>
          <span id="pgn" aria-live="polite">
            {page} of {pages}
          </span>
          <button type="button" className="ib2" aria-label="Page after" onClick={() => turn(page + 1)}>
            <Chevron next />
          </button>
        </div>
      )}
      {!file.missing && (
        <button type="button" className="btn sec sm" onClick={() => void openOutside()}>
          <svg className="lu" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          </svg>{' '}
          Open outside
        </button>
      )}
    </header>
  )

  if (file.missing) return <Moved file={file} onReplace={onReplace} onTakeOff={onTakeOff} />

  return (
    <div className="reader" style={{ ['--c' as string]: `var(--${course.token})`, ['--onc' as string]: `var(--on-${course.token})` }}>
      {header}
      <nav aria-label="Pages">
        {readable &&
          stripPages(page, pages).map((n) => (
            <button key={n} type="button" className={n === page ? 'pth on' : 'pth'} aria-label={`Page ${n}`} aria-current={n === page ? 'page' : undefined} onClick={() => turn(n)}>
              <i />
              <i />
              <i />
              <i />
              <small>{n}</small>
            </button>
          ))}
      </nav>
      <div className="paperw">
        {readable ? (
          <Page key={page} file={file} page={page} highlights={marks} onPick={onPick} />
        ) : (
          <article className="paperp">
            <small>
              {file.courseCode}, {file.name}
            </small>
            <p>{KIND_NAMES[file.kind]} files open in their own program.</p>
          </article>
        )}
        {readable && (
          // Pressing a button must not drop the selection it is about to use.
          <div className="sel" onMouseDown={(e) => e.preventDefault()}>
            <button type="button" onClick={() => void highlight()}>
              Highlight
            </button>
            <button type="button" onClick={makeCard}>
              Make a card
            </button>
            <button type="button" onClick={() => void askInNote()}>
              Ask in a note
            </button>
          </div>
        )}
      </div>
      <aside>
        <SecHead name="from-this-file/" note={marks.length + cards.length} />
        <ul className="plain">
          {marks.map((h) => (
            <li key={`h${h.id}`}>
              <span>
                <b>{h.text.length > 60 ? `${h.text.slice(0, 60).trimEnd()}…` : h.text}</b>
                <small>highlight, page {h.page}</small>
              </span>
            </li>
          ))}
          {cards.map((c, i) => (
            <li key={`c${i}`}>
              <span>
                <b>{c}</b>
                <small>card, box 1</small>
              </span>
            </li>
          ))}
        </ul>
        <Maker course={course} question={q} answer={a} onQuestion={setQ} onAnswer={setA} onKeep={() => void keep()} busy={busy} questionRef={question} cardRef={card} />
        <button type="button" className="lnk files-off" onClick={() => onTakeOff(file)}>
          Take it off the shelf
        </button>
      </aside>
    </div>
  )
}
