import { useState } from 'react'
import { Copy, ExternalLink } from 'lucide-react'
import { Badge, Button, Card, EmptyState, Input, Select, Spinner, useToast } from '../../components/ui'
import { manilaDateKey } from '../../lib/dates'
import type { CareerItemView, CareerStatus } from './careerApi'
import { COSTS, CREDENTIALS, KINDS, LEVELS, STATUSES, TRACKS, useCareerItems, useCareerResume, useSetCareerProgress } from './careerApi'
import { CATEGORY_LABELS } from './dojoLib'
import './dojo.css'

/** Certifications, courses and competitions: plan them, track them, and copy the earned ones as résumé lines. */
export function CareerTab() {
  const [track, setTrack] = useState('')
  const [cost, setCost] = useState('')
  const [level, setLevel] = useState('')
  const items = useCareerItems({ track: track || undefined, cost: cost || undefined, level: level || undefined })
  const rows = items.data ?? []

  return (
    <div className="dojo-stack">
      <Card role="region" aria-labelledby="career-browse" className="dojo-section">
        <h2 id="career-browse" className="dojo-section__title">Certifications, courses and competitions</h2>
        <p className="dojo-muted dojo-small dojo-lead">Free first. Costs are only what each provider's page says; check before you pay.</p>
        <div className="dojo-filters">
          <Select label="Track" value={track} onChange={(e) => setTrack(e.target.value)}>
            <option value="">All tracks</option>
            {TRACKS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </Select>
          <Select label="Cost" value={cost} onChange={(e) => setCost(e.target.value)}>
            <option value="">Any cost</option>
            {Object.entries(COSTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Select label="Level" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">Any level</option>
            {Object.entries(LEVELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </div>
        {items.isPending ? (
          <Spinner label="Loading career items" />
        ) : rows.length === 0 ? (
          <EmptyState title="Nothing matches" description="Loosen a filter." />
        ) : (
          <ul className="dojo-list">
            {rows.map((row) => <CareerRow key={row.item.id} row={row} />)}
          </ul>
        )}
      </Card>
      <ResumeCard />
    </div>
  )
}

function CareerRow({ row }: { row: CareerItemView }) {
  const { item, progress, prepCount } = row
  const set = useSetCareerProgress()
  const { toast } = useToast()
  const [earnedOn, setEarnedOn] = useState(progress?.earnedOn ?? '')
  const [credentialUrl, setCredentialUrl] = useState(progress?.credentialUrl ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [today] = useState(() => manilaDateKey(new Date()))

  function update(status: CareerStatus, extra: { earnedOn?: string; credentialUrl?: string } = {}) {
    setErrors({})
    set.mutate(
      { id: item.id, status, ...extra },
      {
        onSuccess: (saved) => {
          setEarnedOn(saved.progress?.earnedOn ?? '')
          setCredentialUrl(saved.progress?.credentialUrl ?? '')
          if (status === 'earned') toast({ message: `${item.title} added to your résumé lines.` })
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
    <li className="dojo-list__row dojo-career">
      <div className="dojo-item__main">
        <div className="dojo-item__meta">
          <Badge tone={item.cost === 'paid' ? 'neutral' : 'success'}>{COSTS[item.cost]}</Badge>
          <span>{KINDS[item.kind]}</span>
          <span>{LEVELS[item.level]}</span>
          <span>{CREDENTIALS[item.credential]}</span>
          <span>{TRACKS.find((t) => t.value === item.track)?.label}</span>
        </div>
        <h3 className="dojo-item__title">{item.title}</h3>
        <p className="dojo-muted dojo-small">{item.provider}{item.costNote ? ` · ${item.costNote}` : ''}</p>
        <p className="dojo-item__learn">{item.why}</p>
        {progress?.status === 'in-progress' && item.dojo.length > 0 && (
          <p className="dojo-prep">
            {prepCount} {item.dojo.map((c) => CATEGORY_LABELS[c]).join(' / ')} {prepCount === 1 ? 'challenge' : 'challenges'} solved since {progress.startedOn}
          </p>
        )}
      </div>
      <div className="dojo-career__side">
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="ui-btn ui-btn--secondary ui-btn--sm" aria-label={`Open ${item.title} (opens in a new tab)`}>
          <ExternalLink size={14} aria-hidden="true" /> Open
        </a>
        <Select label="Status" value={progress?.status ?? ''} onChange={(e) => update(e.target.value as CareerStatus)}>
          {!progress && <option value="">Not tracked</option>}
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </Select>
        {progress?.status === 'earned' && (
          <div className="dojo-career__earned">
            <Input label="Earned on" type="date" max={today} value={earnedOn} onChange={(e) => setEarnedOn(e.target.value)} error={errors.earnedOn} />
            <Input label="Credential link" type="url" placeholder="https://" value={credentialUrl} onChange={(e) => setCredentialUrl(e.target.value)} error={errors.credentialUrl} />
            <Button size="sm" variant="secondary" loading={set.isPending} onClick={() => update('earned', { earnedOn, credentialUrl })}>Save</Button>
          </div>
        )}
      </div>
    </li>
  )
}

function ResumeCard() {
  const resume = useCareerResume()
  const { toast } = useToast()
  const text = resume.data?.text ?? ''

  return (
    <Card role="region" aria-labelledby="career-resume" className="dojo-section">
      <div className="dojo-today__head">
        <h2 id="career-resume" className="dojo-section__title">Résumé lines</h2>
        {text && (
          <Button
            size="sm"
            variant="secondary"
            icon={<Copy size={14} />}
            onClick={() =>
              navigator.clipboard.writeText(text).then(
                () => toast({ message: 'Copied' }),
                () => toast({ message: 'Could not copy. Select the text instead.', tone: 'danger' }),
              )
            }
          >
            Copy
          </Button>
        )}
      </div>
      {text ? <pre className="dojo-resume">{text}</pre> : <p className="dojo-muted">Mark an item as earned and its line appears here, grouped by track.</p>}
    </Card>
  )
}
