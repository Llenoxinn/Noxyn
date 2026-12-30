import { Fragment, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router'
import { ExternalLink, Share } from 'lucide-react'
import { useToast } from '../components/ui'
import { CREDENTIALS, COSTS, KINDS, LEVELS, TRACKS, useCareerItems, useCareerResume, useSetCareerProgress } from '../features/dojo/careerApi'
import type { CareerItemView, CareerStatus } from '../features/dojo/careerApi'
import '../features/dojo/dojoPages.css'
import { CATEGORY_LABELS } from '../features/dojo/dojoLib'
import { careerHeadline, careerLines, stopStatus } from '../features/dojo/dojoView'
import type { Stop } from '../features/dojo/dojoView'
import { Modal } from '../features/dojo/Modal'
import { useCareerCommand } from '../features/dojo/useCareerCommand'
import { Sound } from '../lib/sound'
import { Beads } from '../nx/Beads'
import { Field } from '../nx/Field'
import { Loading, TickIcon } from '../nx/icons'
import { SecHead } from '../nx/SecHead'
import { State } from '../nx/State'
import { CareerMap } from '../nx/viz/CareerMap'
import { CAREER_LINES, mapLayout } from '../nx/viz/geometry'
import type { CareerLine } from '../nx/viz/geometry'

/** The prototype's map is 1344 wide; a stop's button is 153.2 of them (11.4%). */
const MAP_W = 1344
const STOP_W = 153.216
const BEADS: { value: CareerStatus | 'open'; label: string }[] = [{ value: 'open', label: 'Open' }, { value: 'planned', label: 'Planned' }, { value: 'in-progress', label: 'On the way' }, { value: 'earned', label: 'Earned' }]
const WORDS = ['open', 'planned', 'on the way', 'earned']
const pct = (part: number, whole: number) => `${(part / whole) * 100}%`

const WIDE = '(min-width: 761px)'
function useWide() {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia?.(WIDE)
      query?.addEventListener('change', changed)
      return () => query?.removeEventListener('change', changed)
    },
    () => window.matchMedia?.(WIDE).matches ?? true,
  )
}

/** /dojo/career: certificates, courses and competitions as a transit map. */
export function CareerPage() {
  useCareerCommand()
  const [filters, setFilters] = useState({ track: '', cost: '', level: '' })
  const all = useCareerItems({})
  const shown = useCareerItems({ track: filters.track || undefined, cost: filters.cost || undefined, level: filters.level || undefined })
  const [picked, setPicked] = useState('')
  const [dialog, setDialog] = useState<'filter' | 'resume' | null>(null)
  const wide = useWide()

  if (all.isPending) return <Loading />
  if (all.isError || !all.data) return <p className="pad mut">Could not load career items.</p>

  const views = all.data
  const lines = careerLines(shown.data ?? [])
  const ordered = CAREER_LINES.flatMap((k) => lines[k])
  const selected = (ordered.find((s) => s.view.item.id === picked) ?? ordered[0])?.view
  const count = (status: number) => views.filter((v) => stopStatus(v) === status).length
  const on = Object.values(filters).filter(Boolean).length
  function pick(id: string) {
    setPicked(id)
    Sound.play('tap')
  }
  const links = (
    <>
      <button type="button" className="lnk" style={{ marginRight: 14 }} onClick={() => setDialog('filter')}>{on ? `Filter the map, ${on} on` : 'Filter the map'}</button>
      <button type="button" className="lnk" style={{ marginRight: 14 }} onClick={() => setDialog('resume')}>Résumé lines</button>
    </>
  )

  return (
    <>
      {views.length > 0 && views.every((v) => !v.progress) && <State kind="career" on={[() => document.getElementById('career-map')?.scrollIntoView()]} />}
      <header className="calhead">
        <h1 className="h2">{careerHeadline(views)}</h1>
        <span className="grow" />
        <p className="mut">{count(1)} planned, {count(0)} open</p>
        <Link className="btn sec" to="/poster">
          <Share className="lu" size={16} aria-hidden="true" /> Poster
        </Link>
      </header>
      <div id="career-map">
        {wide ? <TransitMap lines={lines} selected={selected?.item.id} onPick={pick} /> : <VerticalLines lines={lines} selected={selected?.item.id} onPick={pick} />}
      </div>
      {selected ? (
        <Ticket key={selected.item.id} view={selected}>{links}</Ticket>
      ) : (
        <section className="pad">
          <p className="mut">Nothing matches. Loosen a filter.</p>
          {links}
        </section>
      )}
      {dialog === 'filter' && (
        <Modal name="filter/" onClose={() => setDialog(null)}>
          {(
            [
              ['track', 'Track', 'All tracks', TRACKS.map((t) => [t.value, t.label])],
              ['cost', 'Cost', 'Any cost', Object.entries(COSTS)],
              ['level', 'Level', 'Any level', Object.entries(LEVELS)],
            ] as const
          ).map(([key, label, any, options]) => (
            <label key={key} className="acts">
              <b>{label}</b>
              <select className="inp" value={filters[key]} onChange={(e) => setFilters((f) => ({ ...f, [key]: e.target.value }))}>
                <option value="">{any}</option>
                {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
            </label>
          ))}
          <p className="mut">Free first. Costs are only what each provider's page says; check before you pay.</p>
        </Modal>
      )}
      {dialog === 'resume' && (
        <Modal name="resume-lines/" onClose={() => setDialog(null)}>
          <Resume />
        </Modal>
      )}
    </>
  )
}

interface LinesProps {
  lines: Record<CareerLine, Stop[]>
  selected?: string
  onPick: (id: string) => void
}

function TransitMap({ lines, selected, onPick }: LinesProps) {
  const map = mapLayout(lines)
  // A map wider than the prototype's keeps its scale and scrolls sideways, so its stops stay readable.
  const over = map.width / MAP_W
  return (
    <div style={over > 1 ? { overflowX: 'auto' } : undefined}>
      <div className="tmap" style={over > 1 ? { width: `calc(min(100%, 1440px) * ${over})`, margin: 0 } : undefined}>
        <CareerMap lines={lines} />
        {CAREER_LINES.map((key, i) =>
          lines[key].length === 0 ? null : (
            <Fragment key={key}>
              <b className="ln" style={{ left: pct(114, map.width), top: pct(map.y(i, 0) - 44, map.height) }}>{key}/</b>
              {map.stops(key).map((s) => {
                const { view } = lines[key][s.index]
                return (
                  <button
                    key={view.item.id}
                    type="button"
                    className={`stop s${s.status}`}
                    aria-pressed={view.item.id === selected}
                    aria-label={`${view.item.title}, ${WORDS[s.status]}`}
                    style={{ left: pct(s.x - 15, map.width), top: pct(s.y - 20, map.height), width: pct(STOP_W, map.width) }}
                    onClick={() => onPick(view.item.id)}
                  >
                    <b>{view.item.title}</b>
                    <small>{view.item.provider}</small>
                  </button>
                )
              })}
            </Fragment>
          ),
        )}
      </div>
    </div>
  )
}

/** The phone's lines, one under the other. */
function VerticalLines({ lines, selected, onPick }: LinesProps) {
  return (
    <div className="vlines">
      {CAREER_LINES.filter((key) => lines[key].length > 0).map((key) => (
        <section key={key}>
          <SecHead name={`${key}/`} note={`${lines[key].filter((s) => s.status === 3).length} earned`} />
          <ol>
            {lines[key].map(({ view, status }, i) => (
              <li key={view.item.id} className={`s${status} ${(lines[key][i + 1]?.status ?? 0) >= 2 ? 'to' : ''}`}>
                <button type="button" aria-pressed={view.item.id === selected} onClick={() => onPick(view.item.id)}>
                  <i aria-label={WORDS[status]} role="img">{status === 3 && <TickIcon />}</i>
                  <span>
                    <b>{view.item.title}</b>
                    <small>{view.item.provider}, {view.item.level}</small>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

/** The stop you picked: what it is, and how far you are. */
function Ticket({ view, children }: { view: CareerItemView; children: React.ReactNode }) {
  const { item, progress, prepCount } = view
  const set = useSetCareerProgress()
  const { toast } = useToast()
  const [earnedOn, setEarnedOn] = useState(progress?.earnedOn ?? '')
  const [credentialUrl, setCredentialUrl] = useState(progress?.credentialUrl ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  // The bead moves at the click, not when the answer comes back.
  const status = (set.isPending ? set.variables.status : progress?.status) ?? 'open'
  const bad = (key: string) => (errors[key] ? { status: 'bad' as const, message: errors[key] } : {})

  function update(next: CareerStatus, extra: { earnedOn?: string; credentialUrl?: string } = {}) {
    setErrors({})
    set.mutate(
      { id: item.id, status: next, ...extra },
      {
        onSuccess: (saved) => {
          setEarnedOn(saved.progress?.earnedOn ?? '')
          setCredentialUrl(saved.progress?.credentialUrl ?? '')
          if (next === 'earned') {
            Sound.play('gong')
            toast({ message: `${item.title} added to your résumé lines.` })
          }
        },
        onError: (error) => {
          const fields = (error as { fieldErrors?: Record<string, string> }).fieldErrors ?? {}
          setErrors(fields)
          if (Object.keys(fields).length === 0) toast({ message: 'Could not save progress.', tone: 'danger' })
        },
      },
    )
  }

  return (
    <section className="ticket" aria-label="Selected stop">
      <div>
        <p className="path">{item.track} line, {item.level}</p>
        <h2>{item.title}</h2>
        <p className="mut">{item.provider}. {COSTS[item.cost]}.</p>
        <p>{item.why}</p>
        <p className="mut">{KINDS[item.kind]}, {CREDENTIALS[item.credential].toLowerCase()}.{item.costNote && ` ${item.costNote}.`}</p>
        {progress?.status === 'in-progress' && item.dojo.length > 0 && (
          <p className="mut">
            {prepCount} {item.dojo.map((c) => CATEGORY_LABELS[c]).join(' / ')} {prepCount === 1 ? 'challenge' : 'challenges'} solved since {progress.startedOn}
          </p>
        )}
        <a className="btn sec sm" style={{ marginRight: 14 }} href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`Open the course: ${item.title} (opens in a new tab)`}>
          <ExternalLink className="lu" size={14} aria-hidden="true" /> Open the course
        </a>
        {children}
      </div>
      <div>
        <Beads
          across
          label="Status"
          options={BEADS}
          value={status}
          onChange={(next) => {
            if (next === status) return
            // The API has no way back to "not tracked".
            if (next === 'open') toast({ message: 'A tracked stop cannot go back to open.' })
            else update(next)
          }}
        />
        {progress?.status === 'earned' && (
          <form
            className="vars"
            style={{ marginTop: 18 }}
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              update('earned', { earnedOn, credentialUrl })
            }}
          >
            <Field label="Earned on" type="date" value={earnedOn} onChange={(e) => setEarnedOn(e.target.value)} {...bad('earnedOn')} />
            <Field label="Credential link" type="url" placeholder="https://" value={credentialUrl} onChange={(e) => setCredentialUrl(e.target.value)} {...bad('credentialUrl')} />
            <div className="acts">
              <button type="submit" className="btn sec sm" disabled={set.isPending}>Save</button>
            </div>
          </form>
        )}
      </div>
    </section>
  )
}

/** The earned stops as résumé lines, grouped by track by the API. */
function Resume() {
  const resume = useCareerResume()
  const { toast } = useToast()
  const text = resume.data?.text ?? ''

  if (!text) return <p className="mut">Mark an item as earned and its line appears here, grouped by track.</p>
  return (
    <>
      <pre>{text}</pre>
      <div className="acts">
        <button
          type="button"
          className="btn sec sm"
          onClick={() =>
            navigator.clipboard.writeText(text).then(
              () => toast({ message: 'Copied' }),
              () => toast({ message: 'Could not copy. Select the text instead.', tone: 'danger' }),
            )
          }
        >
          Copy
        </button>
      </div>
    </>
  )
}
