import { useMemo, useState } from 'react'
import { Flame } from 'lucide-react'
import { Badge, Card, EmptyState, Input, Select, Spinner } from '../../components/ui'
import { manilaDateKey } from '../../lib/dates'
import { useDojoItems, useDojoStats, useDojoTechniques, useReportDeadLink } from './dojoApi'
import type { DojoKind } from './dojoApi'
import { CATEGORIES, CATEGORY_LABELS, heatmapWeeks, statusLabel } from './dojoLib'
import { ItemLink, WarningBadges } from './ItemLink'

/** Streak, solved per category, the 26-week heatmap and per-platform counts. */
export function DojoProgress() {
  const stats = useDojoStats()
  const [today] = useState(() => manilaDateKey(new Date()))
  const weeks = useMemo(() => heatmapWeeks(stats.data?.heatmap ?? [], today), [stats.data, today])

  if (stats.isPending) return <Spinner label="Loading progress" />
  if (stats.isError || !stats.data) return <p className="dojo-muted">Could not load progress.</p>
  const { streak, rungs, platforms } = stats.data

  return (
    <Card role="region" aria-labelledby="dojo-progress" className="dojo-section">
      <h2 id="dojo-progress" className="dojo-section__title">Progress</h2>
      <p className="dojo-streak">
        <Flame size={20} aria-hidden="true" />
        <strong>{streak}</strong> {streak === 1 ? 'day' : 'days'} in a row
      </p>

      <ul className="dojo-rungs" aria-label="Solved challenges per category">
        {rungs.map((r) => (
          <li key={r.category} className="dojo-rung">
            <span className="dojo-rung__label">{CATEGORY_LABELS[r.category]}</span>
            <span className="dojo-rung__bar" aria-hidden="true">
              <span style={{ width: `${r.total ? (r.solved / r.total) * 100 : 0}%` }} />
            </span>
            <span className="dojo-rung__n">{r.solved}/{r.total}</span>
          </li>
        ))}
      </ul>

      <h3 className="dojo-subtitle">Last 26 weeks</h3>
      <div className="dojo-heatmap" role="img" aria-label={`Check-in days in the last 26 weeks: ${stats.data.heatmap.length}`}>
        {weeks.map((column, w) => (
          <div key={w} className="dojo-heatmap__col">
            {column.map((cell, d) => (
              <span
                key={d}
                className={cell ? `dojo-heat dojo-heat--${Math.min(cell.count, 3)}` : 'dojo-heat dojo-heat--none'}
                title={cell ? `${cell.date}: ${cell.count}` : undefined}
              />
            ))}
          </div>
        ))}
      </div>

      {platforms.length > 0 && (
        <>
          <h3 className="dojo-subtitle">Platforms</h3>
          <table className="dojo-table">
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
    </Card>
  )
}

/** Every "what I learned" and "technique I'm stealing" line, searchable, linking back to its item. */
export function TechniqueIndex() {
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const techniques = useDojoTechniques({ q: q.trim() || undefined, category: category || undefined })

  return (
    <Card role="region" aria-labelledby="dojo-techniques" className="dojo-section">
      <h2 id="dojo-techniques" className="dojo-section__title">Technique index</h2>
      <div className="dojo-filters">
        <Input label="Search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. format string" />
        <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
        </Select>
      </div>
      {techniques.isPending ? (
        <Spinner label="Loading techniques" />
      ) : (techniques.data ?? []).length === 0 ? (
        <p className="dojo-muted">{q || category ? 'No technique matches.' : 'Check in with a reflection and it shows up here.'}</p>
      ) : (
        <ul className="dojo-list">
          {(techniques.data ?? []).map((t) => (
            <li key={t.checkInId} className="dojo-list__row">
              <p className="dojo-technique">{t.text}</p>
              <p className="dojo-muted dojo-small">
                <a href={t.url} target="_blank" rel="noopener noreferrer">{t.title}</a> · {t.platform} · {CATEGORY_LABELS[t.category]} · {t.date}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** Every reported dead link, any category, until it is cleared. Renders nothing when none are flagged. */
export function DeadLinkList() {
  const items = useDojoItems({ dead: true })
  const report = useReportDeadLink()
  const rows = items.data ?? []
  if (rows.length === 0) return null

  return (
    <Card role="region" aria-labelledby="dojo-dead" className="dojo-section">
      <h2 id="dojo-dead" className="dojo-section__title">Reported dead links</h2>
      <p className="dojo-muted dojo-small dojo-lead">The daily pick skips these. Clear one once its page works again.</p>
      <ul className="dojo-list">
        {rows.map(({ item }) => (
          <li key={item.id} className="dojo-list__row dojo-catalog__row">
            <div className="dojo-item__main">
              <div className="dojo-item__meta">
                <span>{CATEGORY_LABELS[item.category]}</span>
                <span>{item.platform}</span>
              </div>
              <h3 className="dojo-item__title">{item.title}</h3>
            </div>
            <div className="dojo-item__actions">
              <ItemLink item={item} />
              <button type="button" className="dojo-textbtn" onClick={() => report.mutate({ itemId: item.id, dead: false })} aria-label={`Clear dead link: ${item.title}`}>
                Link works again
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}

const KINDS: { value: DojoKind | ''; label: string }[] = [
  { value: '', label: 'All kinds' },
  { value: 'challenge', label: 'Challenges' },
  { value: 'lesson', label: 'Lessons' },
  { value: 'writeup', label: 'Writeups' },
  { value: 'setup', label: 'Setup' },
]

/** The catalog with warnings, status and the dead-link flag. Flagged items are listed first so they can be fixed. */
export function CatalogBrowser() {
  const [category, setCategory] = useState('web')
  const [kind, setKind] = useState('')
  const [q, setQ] = useState('')
  const items = useDojoItems({ category: category || undefined, kind: kind || undefined, q: q.trim() || undefined })
  const report = useReportDeadLink()
  const rows = useMemo(() => [...(items.data ?? [])].sort((a, b) => Number(b.dead) - Number(a.dead)), [items.data])

  return (
    <Card role="region" aria-labelledby="dojo-catalog" className="dojo-section">
      <h2 id="dojo-catalog" className="dojo-section__title">Catalog</h2>
      <p className="dojo-muted dojo-small dojo-lead">Noxyn only links out. Solve on the platform itself, then check in here.</p>
      <div className="dojo-filters">
        <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
        </Select>
        <Select label="Kind" value={kind} onChange={(e) => setKind(e.target.value)}>
          {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </Select>
        <Input label="Search" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {items.isPending ? (
        <Spinner label="Loading catalog" />
      ) : rows.length === 0 ? (
        <EmptyState title="No items match" description="Try another category or search." />
      ) : (
        <ul className="dojo-list">
          {rows.map(({ item, dead, status }) => (
            <li key={item.id} className="dojo-list__row dojo-catalog__row">
              <div className="dojo-item__main">
                <div className="dojo-item__meta">
                  <span>Rung {item.rung}</span>
                  <span>{item.platform}</span>
                  {status && <Badge tone={status === 'solved' ? 'success' : 'neutral'}>{statusLabel(item.kind, status)}</Badge>}
                  {dead && <Badge tone="danger">Dead link</Badge>}
                  {item.requires.length > 0 && <span>Needs {item.requires.join(', ')}</span>}
                  <WarningBadges item={item} />
                </div>
                <h3 className="dojo-item__title">{item.title}</h3>
                <p className="dojo-item__learn">{item.learn}</p>
              </div>
              <div className="dojo-item__actions">
                <ItemLink item={item} />
                <button
                  type="button"
                  className="dojo-textbtn"
                  onClick={() => report.mutate({ itemId: item.id, dead: !dead })}
                  aria-label={`${dead ? 'Clear dead link' : 'Report dead link'}: ${item.title}`}
                >
                  {dead ? 'Link works again' : 'Report dead link'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
