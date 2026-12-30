/** What the practice page keeps behind its header links: the catalog, the moves and the record. */
import { useMemo, useState } from 'react'
import { Field } from '../../nx/Field'
import { manilaDateKey } from '../../lib/dates'
import { useDojoItems, useDojoStats, useDojoTechniques, useReportDeadLink } from './dojoApi'
import type { DojoItemView, DojoKind } from './dojoApi'
import { CATEGORIES, CATEGORY_LABELS, heatmapWeeks, statusLabel } from './dojoLib'
import { shortDate } from './dojoView'
import { OutLink, Warnings } from './OutLink'

const KINDS: { value: DojoKind | ''; label: string }[] = [
  { value: '', label: 'All kinds' },
  { value: 'challenge', label: 'Challenges' },
  { value: 'lesson', label: 'Lessons' },
  { value: 'writeup', label: 'Writeups' },
  { value: 'setup', label: 'Setup' },
]

function ItemRow({ view, detailed, toggle }: { view: DojoItemView; detailed?: boolean; toggle: (dead: boolean) => void }) {
  const { item, dead, status } = view
  return (
    <li className="task">
      <div>
        <b>{item.title}</b>
        <small>
          {detailed ? `Rung ${item.rung}, ` : `${CATEGORY_LABELS[item.category]}, `}
          {item.platform}
          {detailed && status && `, ${statusLabel(item.kind, status).toLowerCase()}`}
          {detailed && dead && <b className="t-soon">, dead link</b>}
          {detailed && item.requires.length > 0 && `, needs ${item.requires.join(', ')}`}
          {detailed && <Warnings item={item} />}
        </small>
        {detailed && <p className="mut">{item.learn}</p>}
      </div>
      <OutLink item={item} className="btn sec sm" aria-label={`Open: ${item.title} (opens in a new tab)`}>Open</OutLink>
      <button type="button" className="lnk" onClick={() => toggle(!dead)} aria-label={`${dead ? 'Clear dead link' : 'Report dead link'}: ${item.title}`}>
        {dead ? 'Link works again' : 'Report dead link'}
      </button>
    </li>
  )
}

/** Every reported dead link, any category, until it is cleared. Renders nothing when none are flagged. */
export function DeadLinkList() {
  const items = useDojoItems({ dead: true })
  const report = useReportDeadLink()
  const rows = items.data ?? []
  if (rows.length === 0) return null

  return (
    <section aria-label="Reported dead links">
      <header className="sec">
        <h2>dead-links/</h2>
        <span>the daily pick skips these</span>
      </header>
      <ul className="tasks">
        {rows.map((view) => (
          <ItemRow key={view.item.id} view={view} toggle={(dead) => report.mutate({ itemId: view.item.id, dead })} />
        ))}
      </ul>
    </section>
  )
}

/** The catalog with warnings, status and the dead-link flag. Flagged items are listed first so they can be fixed. */
export function Catalog() {
  const [category, setCategory] = useState('web')
  const [kind, setKind] = useState('')
  const [q, setQ] = useState('')
  const items = useDojoItems({ category: category || undefined, kind: kind || undefined, q: q.trim() || undefined })
  const report = useReportDeadLink()
  const rows = useMemo(() => [...(items.data ?? [])].sort((a, b) => Number(b.dead) - Number(a.dead)), [items.data])

  return (
    <>
      <p className="mut">Noxyn only links out. Solve on the platform itself, then check in here.</p>
      <div className="acts">
        <select className="inp" style={{ width: 'auto' }} aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
        </select>
        <select className="inp" style={{ width: 'auto' }} aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value)}>
          {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
      </div>
      <Field label="Search" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      {items.isPending ? (
        <p className="mut" role="status">Loading catalog</p>
      ) : rows.length === 0 ? (
        <p className="mut">No items match. Try another category or search.</p>
      ) : (
        <ul className="tasks" aria-label="Catalog items">
          {rows.map((view) => (
            <ItemRow key={view.item.id} view={view} detailed toggle={(dead) => report.mutate({ itemId: view.item.id, dead })} />
          ))}
        </ul>
      )}
    </>
  )
}

/** Every "what I learned" and "technique I'm stealing" line, searchable, linking back to its item. */
export function Moves() {
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const moves = useDojoTechniques({ q: q.trim() || undefined, category: category || undefined })

  return (
    <>
      <Field label="Search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. format string" data-autofocus />
      <select className="inp" aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
        <option value="">All</option>
        {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
      </select>
      {moves.isPending ? (
        <p className="mut" role="status">Loading techniques</p>
      ) : (moves.data ?? []).length === 0 ? (
        <p className="mut">{q || category ? 'No technique matches.' : 'Check in with a reflection and it shows up here.'}</p>
      ) : (
        <div>
          {(moves.data ?? []).map((m) => (
            <blockquote key={m.checkInId} style={{ marginBottom: 20 }}>
              {m.text}
              <small>
                <a href={m.url} target="_blank" rel="noopener noreferrer">{m.title}</a>, {m.platform}, {CATEGORY_LABELS[m.category]}, {shortDate(m.date)}
              </small>
            </blockquote>
          ))}
        </div>
      )}
    </>
  )
}

/** The last 26 weeks and the count per platform. */
export function Record() {
  const stats = useDojoStats()
  const [today] = useState(() => manilaDateKey(new Date()))
  const weeks = useMemo(() => heatmapWeeks(stats.data?.heatmap ?? [], today), [stats.data, today])
  if (!stats.data) return <p className="mut">Could not load progress.</p>
  const { heatmap, platforms } = stats.data

  return (
    <>
      <h3>Last 26 weeks</h3>
      <div className="dj-heat" role="img" aria-label={`Check-in days in the last 26 weeks: ${heatmap.length}`}>
        {weeks.map((column, w) => (
          <div key={w}>
            {column.map((cell, d) => (
              <i key={d} className={cell ? (cell.count ? `n${Math.min(cell.count, 3)}` : undefined) : 'none'} title={cell ? `${cell.date}: ${cell.count}` : undefined} />
            ))}
          </div>
        ))}
      </div>
      {platforms.length > 0 && (
        <>
          <h3>Platforms</h3>
          <table className="mot">
            <thead>
              <tr><th scope="col">Platform</th><th scope="col">Solved</th><th scope="col">Attempted</th><th scope="col">Stuck</th></tr>
            </thead>
            <tbody>
              {platforms.map((p) => (
                <tr key={p.platform}><th scope="row">{p.platform}</th><td>{p.solved}</td><td>{p.attempted}</td><td>{p.stuck}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  )
}
