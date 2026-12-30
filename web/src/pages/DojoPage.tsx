import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Share } from 'lucide-react'
import { CheckInDialog } from '../features/dojo/CheckInDialog'
import { isDojoDay, useDojoItems, useDojoStats, useDojoTechniques, useDojoToday } from '../features/dojo/dojoApi'
import type { DojoItem, DojoPending, DojoStats } from '../features/dojo/dojoApi'
import '../features/dojo/dojoPages.css'
import { CATEGORY_LABELS } from '../features/dojo/dojoLib'
import { beltDays, beltLeft, rackRows, shortDate } from '../features/dojo/dojoView'
import { Modal } from '../features/dojo/Modal'
import { Catalog, DeadLinkList, Moves, Record } from '../features/dojo/panels'
import { DaySet, StartDay } from '../features/dojo/TodaySet'
import { useCareerCommand } from '../features/dojo/useCareerCommand'
import { manilaDateKey } from '../lib/dates'
import { Loading } from '../nx/icons'
import { SecHead } from '../nx/SecHead'
import { State } from '../nx/State'
import { Belt } from '../nx/viz/Belt'
import { Rack } from '../nx/viz/Rack'

type Panel = 'catalog' | 'moves' | 'record'
const PANELS: Record<Panel, string> = { catalog: 'catalog/', moves: 'stolen-moves/', record: 'record/' }

/** /dojo: daily practice. Noxyn recommends and links out; it never hosts or checks challenges. */
export function DojoPage() {
  useCareerCommand()
  const navigate = useNavigate()
  const today = useDojoToday()
  const stats = useDojoStats()
  const dead = useDojoItems({ dead: true })
  const [checking, setChecking] = useState<DojoItem | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)

  if (today.isPending || stats.isPending) return <Loading />

  const data = today.data
  const day = isDojoDay(data) ? data : null
  const pending = !day && (data as DojoPending | undefined)?.pending === true ? (data as DojoPending) : null
  const finished = day !== null && day.items.length > 0 && day.items.every((i) => i.checkIn)

  const deadCount = dead.data?.length ?? 0
  const catalogLink = (
    <button type="button" className="lnk" onClick={() => setPanel('catalog')}>
      {deadCount ? `Catalog, ${deadCount} dead link${deadCount === 1 ? '' : 's'}` : 'Catalog'}
    </button>
  )
  const progress = stats.data ? (
    <Progress stats={stats.data} onRecord={() => setPanel('record')} />
  ) : (
    <p className="pad mut">Could not load progress.</p>
  )

  return (
    <>
      {finished && <State kind="dojo" count={day.items.length} on={[() => navigate('/poster')]} />}
      {progress}
      {/* With the set finished there is no today/ or stolen-moves/ section to hold these. */}
      {finished && (
        <div className="pad acts">
          <button type="button" className="lnk" onClick={() => setPanel('moves')}>All moves</button>
          {catalogLink}
        </div>
      )}
      {!finished && (
        <div className="cols wide dj">
          <section aria-label="Today">
            {day ? (
              <DaySet day={day} onCheckIn={setChecking}>{catalogLink}</DaySet>
            ) : pending ? (
              <StartDay pending={pending}>{catalogLink}</StartDay>
            ) : (
              <>
                <SecHead name="today/">{catalogLink}</SecHead>
                <p className="mut">Could not load today's Dojo. Is the API running?</p>
              </>
            )}
          </section>
          <StolenMoves onAll={() => setPanel('moves')} />
        </div>
      )}
      {checking && (
        <CheckInDialog
          item={checking}
          onClose={() => setChecking(null)}
          onSaved={(id) => {
            setChecking(null)
            // Its buttons are gone once checked in: keep the keyboard on the row, or on the page once the set is finished.
            requestAnimationFrame(() => (document.querySelector<HTMLElement>(`[data-item="${CSS.escape(id)}"]`) ?? document.getElementById('main'))?.focus())
          }}
        />
      )}
      {panel && (
        <Modal name={PANELS[panel]} onClose={() => setPanel(null)}>
          {panel === 'catalog' ? (
            <>
              <DeadLinkList />
              <Catalog />
            </>
          ) : panel === 'moves' ? (
            <Moves />
          ) : (
            <Record />
          )}
        </Modal>
      )}
    </>
  )
}

/** The belt, the streak and the rack. */
function Progress({ stats, onRecord }: { stats: DojoStats; onRecord: () => void }) {
  // Every item with its latest status, and every reflected check-in: together they say what hangs on the rack, in order.
  const items = useDojoItems({})
  const moves = useDojoTechniques({})
  const [today] = useState(() => manilaDateKey(new Date()))
  const { streak, rungs } = stats
  const solved = rungs.reduce((sum, r) => sum + r.solved, 0)

  return (
    <section className="prog" aria-label="Progress">
      <div className="belt">
        <div>
          <b>{streak}</b>
          <span>
            {streak === 1 ? 'day' : 'days'} on the mat<small>{beltLeft(streak)} more and the belt changes</small>
          </span>
          <Link className="btn sec" to="/poster">
            <Share className="lu" size={16} aria-hidden="true" /> Poster
          </Link>
        </div>
        <Belt days={beltDays(stats.heatmap, streak, today)} labels />
      </div>
      <div>
        <SecHead name="rack/" note={`${solved} solve${solved === 1 ? '' : 's'}, longer plaques were harder`}>
          <button type="button" className="lnk" onClick={onRecord}>Record</button>
        </SecHead>
        <Rack rows={rackRows(items.data ?? [], moves.data ?? [])} width={620} height={230} cols={3} />
        <ul className="legend six" aria-label="Solved challenges per category">
          {rungs.map((r) => (
            <li key={r.category}>
              {CATEGORY_LABELS[r.category]}
              <b>{r.solved} of {r.total}</b>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** The two latest lines; the rest, with search, is one click away. */
function StolenMoves({ onAll }: { onAll: () => void }) {
  const moves = useDojoTechniques({})

  return (
    <aside aria-label="Stolen moves">
      <SecHead name="stolen-moves/" note="what past you learned" />
      {moves.data?.length === 0 && <p className="mut">Check in with a reflection and it shows up here.</p>}
      {moves.data?.slice(0, 2).map((m) => (
        <blockquote key={m.checkInId}>
          {m.text}
          <small>{m.title}, {CATEGORY_LABELS[m.category]}, {shortDate(m.date)}</small>
        </blockquote>
      ))}
      <button type="button" className="lnk" onClick={onAll}>All moves</button>
    </aside>
  )
}
