import { useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { useBacklinks } from '../../api/hooks'
import type { Note } from '../../api/types'
import { Sound } from '../../lib/sound'
import { numberWord } from '../../lib/words'
import { CourseMark } from '../../nx/Mark'

interface NoteSource {
  kind: 'note'
  id: number
  courseCode: string
  title: string
  origin: 'your note'
  excerpt: string
}

interface WebSource {
  kind: 'web'
  title: string
  origin: string
  url: string
  excerpt: string
}

type SourceItem = NoteSource | WebSource

const FENCE_RE = /^\s*(```|~~~)/
const MD_LINK_RE = /\[([^\]\n]+)\]\((https?:\/\/(?:[^\s()]+|\([^\s()]*\))+)(?:\s+[^)\n]*)?\)/g

/** Extracts unique `http(s)://` Markdown links from `markdown`, skipping fenced code blocks and images. */
function extractWebSources(markdown: string): WebSource[] {
  const out: WebSource[] = []
  const seen = new Set<string>()
  let fenced = false

  for (const line of markdown.split(/\r?\n/)) {
    if (FENCE_RE.test(line)) {
      fenced = !fenced
      continue
    }
    if (fenced) continue

    MD_LINK_RE.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = MD_LINK_RE.exec(line)) !== null) {
      if (match.index > 0 && line[match.index - 1] === '!') continue
      const url = match[2]
      if (seen.has(url)) continue
      let hostname: string
      try {
        hostname = new URL(url).hostname.replace(/^www\./, '')
      } catch {
        continue
      }
      seen.add(url)
      out.push({
        kind: 'web',
        title: match[1].trim() || hostname,
        origin: hostname,
        url,
        excerpt: url,
      })
    }
  }
  return out
}

function GlobeIcon() {
  return (
    <svg className="lu" width={16} height={16} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20" />
    </svg>
  )
}

function formatSubtitle(noteCount: number, webCount: number): string {
  if (noteCount === 0 && webCount === 0) return 'none linked yet'
  const notesPart = noteCount > 0 ? `${numberWord(noteCount).toLowerCase()} of your ${noteCount === 1 ? 'note' : 'notes'}` : ''
  const webPart = webCount > 0 ? `${numberWord(webCount).toLowerCase()} ${webCount === 1 ? 'page' : 'pages'}` : ''
  if (notesPart && webPart) return `${notesPart}, ${webPart}`
  return notesPart || webPart
}

/** Stacked source cards for one note: incoming wiki backlinks plus external links in the body. */
export function SourceStack({ note }: { note: Note }) {
  const backlinks = useBacklinks(note.id)
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const [prevNoteId, setPrevNoteId] = useState(note.id)
  const headRef = useRef<HTMLButtonElement>(null)
  const prevRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)

  if (prevNoteId !== note.id) {
    setPrevNoteId(note.id)
    setOpen(false)
    setAt(0)
  }

  const noteSources = useMemo<NoteSource[]>(
    () =>
      (backlinks.data ?? []).map((b) => ({
        kind: 'note',
        id: b.id,
        courseCode: b.courseCode,
        title: b.title,
        origin: 'your note',
        excerpt: b.excerpt,
      })),
    [backlinks.data],
  )
  const webSources = useMemo(() => extractWebSources(note.body), [note.body])
  const sources = useMemo<SourceItem[]>(() => [...noteSources, ...webSources], [noteSources, webSources])

  const count = sources.length
  const isOpen = open && count > 0
  const safeAt = count > 0 ? ((at % count) + count) % count : 0
  const current = count > 0 ? sources[safeAt] : null
  const subtitle = formatSubtitle(noteSources.length, webSources.length)

  function toggle() {
    if (count === 0) return
    setOpen((v) => !v)
    Sound.play('flip')
    headRef.current?.focus()
  }

  function step(delta: number, focusTarget: HTMLButtonElement | null) {
    if (count === 0) return
    setAt((i) => (i + delta + count) % count)
    Sound.play('tick')
    focusTarget?.focus()
  }

  return (
    <div className={isOpen ? 'src open' : 'src'}>
      <button ref={headRef} type="button" className="src-head" aria-expanded={isOpen} onClick={toggle}>
        <span className="src-tiles">
          {sources.slice(0, 4).map((src, i) => (
            <span
              key={src.kind === 'note' ? `n-${src.id}` : `w-${src.url}`}
              className={isOpen && i === safeAt ? 'src-tile on' : 'src-tile'}
              style={{ ['--i' as string]: i } as CSSProperties}
            >
              {src.kind === 'web' ? <GlobeIcon /> : <CourseMark code={src.courseCode} size={14} />}
            </span>
          ))}
        </span>
        <span>
          <b>
            {count} {count === 1 ? 'source' : 'sources'}
          </b>
          <small>{isOpen ? `${safeAt + 1} of ${count}` : subtitle}</small>
        </span>
      </button>
      {isOpen && current && (
        <div className="src-body">
          <b>{current.title}</b>
          <small>{current.origin}</small>
          <p>{current.excerpt}</p>
          <div>
            <button ref={prevRef} type="button" className="btn ghost sm" onClick={() => step(-1, prevRef.current)}>
              Previous
            </button>
            <button ref={nextRef} type="button" className="btn ghost sm" onClick={() => step(1, nextRef.current)}>
              Next
            </button>
            {current.kind === 'note' ? (
              <Link className="btn sec sm" to={`/notes/${current.id}`}>
                Open
              </Link>
            ) : (
              <a className="btn sec sm" href={current.url} target="_blank" rel="noopener noreferrer">
                Open
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
