import { useState } from 'react'
import { Link } from 'react-router'
import { Dices, Swords } from 'lucide-react'
import { Badge, Button, Card, SegmentedControl, Select, Spinner, useToast } from '../../components/ui'
import type { DojoDay, DojoDayItem, DojoItem, DojoMode, DojoPending } from './dojoApi'
import { isDojoDay, useDojoToday, useRerollDojo, useStartDojoDay } from './dojoApi'
import { CATEGORIES, CATEGORY_LABELS, MODES, SLOT_LABELS, statusLabel, writeupSearchUrl } from './dojoLib'
import { CheckInSheet } from './CheckInSheet'
import { ItemLink, WarningBadges } from './ItemLink'
import './dojo.css'

/** The daily set: pick a mode in the morning, then work through the frozen items. Used on Today and on /dojo. */
export function DojoTodayCard({ showPageLink = false }: { showPageLink?: boolean }) {
  const today = useDojoToday()
  const [checking, setChecking] = useState<DojoItem | null>(null)

  if (today.isPending) {
    return (
      <Card className="dojo-today" aria-busy="true">
        <Spinner label="Loading today's Dojo" />
      </Card>
    )
  }
  if (today.isError) {
    return (
      <Card className="dojo-today">
        <p className="dojo-muted">Could not load today's Dojo. Is the API running?</p>
      </Card>
    )
  }

  const data = today.data
  const isPending = typeof data === 'object' && data !== null && (data as DojoPending).pending === true
  if (!isPending && !isDojoDay(data)) return null

  return (
    <Card className="dojo-today" role="region" aria-labelledby="dojo-today-title">
      <div className="dojo-today__head">
        <h2 id="dojo-today-title" className="dojo-today__title">
          <Swords size={18} aria-hidden="true" /> Dojo
        </h2>
        {showPageLink && <Link to="/dojo" className="dojo-link">Open Dojo</Link>}
      </div>
      {isPending ? <StartDay pending={data as DojoPending} /> : <DayItems day={data as DojoDay} onCheckIn={setChecking} />}
      <CheckInSheet item={checking} open={checking !== null} onClose={() => setChecking(null)} />
    </Card>
  )
}

function StartDay({ pending }: { pending: DojoPending }) {
  const [mode, setMode] = useState<DojoMode>('solve')
  const [category, setCategory] = useState<string>(pending.suggestedCategory)
  const start = useStartDojoDay()
  const { toast } = useToast()
  const hint = MODES.find((m) => m.value === mode)?.hint

  return (
    <div className="dojo-start">
      <p className="dojo-muted">
        Today is <strong>{CATEGORY_LABELS[pending.suggestedCategory]}</strong>. Pick a mode; the set stays fixed until Manila midnight.
      </p>
      <SegmentedControl label="Mode" value={mode} onChange={setMode} options={MODES.map((m) => ({ value: m.value, label: m.label }))} />
      {hint && <p className="dojo-muted dojo-small">{hint}</p>}
      <div className="dojo-start__row">
        <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          {[...CATEGORIES, 'review' as const].map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}{c === pending.suggestedCategory ? ' (today)' : ''}
            </option>
          ))}
        </Select>
        <Button
          variant="primary"
          loading={start.isPending}
          onClick={() =>
            start.mutate(
              { mode, category: category === pending.suggestedCategory ? undefined : category },
              { onError: () => toast({ message: "Could not start today's set.", tone: 'danger' }) },
            )
          }
        >
          Start today
        </Button>
      </div>
    </div>
  )
}

function DayItems({ day, onCheckIn }: { day: DojoDay; onCheckIn: (item: DojoItem) => void }) {
  const reroll = useRerollDojo()
  const { toast } = useToast()
  const done = day.items.filter((i) => i.checkIn).length

  return (
    <>
      <p className="dojo-muted">
        {CATEGORY_LABELS[day.category]} · {MODES.find((m) => m.value === day.mode)?.label} · {done}/{day.items.length} checked in
      </p>
      {day.blockedBy.length > 0 && (
        <p className="dojo-blocked" role="status">
          Every open {CATEGORY_LABELS[day.category]} item needs setup first: {day.blockedBy.join(', ')}. Tick them in{' '}
          <Link to="/settings#dojo">Settings</Link> once ready.
        </p>
      )}
      {day.items.length === 0 ? (
        <p className="dojo-muted">Nothing is due today. Rest, or override the category tomorrow.</p>
      ) : (
        <ol className="dojo-items">
          {day.items.map((entry) => (
            <DayItem
              key={`${entry.slot}-${entry.order}`}
              entry={entry}
              canReroll={!day.rerollUsed && !entry.checkIn && entry.slot !== 'setup'}
              rerolling={reroll.isPending && reroll.variables === entry.item.id}
              onReroll={() =>
                reroll.mutate(entry.item.id, {
                  onError: () => toast({ message: 'Nothing else fits that slot today.', tone: 'danger' }),
                })
              }
              onCheckIn={() => onCheckIn(entry.item)}
            />
          ))}
        </ol>
      )}
      {day.rerollUsed && <p className="dojo-muted dojo-small">Today's reroll is used.</p>}
    </>
  )
}

function DayItem({ entry, canReroll, rerolling, onReroll, onCheckIn }: { entry: DojoDayItem; canReroll: boolean; rerolling: boolean; onReroll: () => void; onCheckIn: () => void }) {
  const { item, slot, checkIn } = entry
  // A challenge in the writeup slot is a two-strikes unlock: link to its writeup instead of the challenge.
  const strikeTwo = slot === 'writeup' && item.kind === 'challenge'

  return (
    <li className={checkIn ? 'dojo-item is-done' : 'dojo-item'}>
      <div className="dojo-item__main">
        <div className="dojo-item__meta">
          <Badge tone={slot === 'setup' ? 'warning' : 'accent'}>{strikeTwo ? 'Writeup unlocked' : SLOT_LABELS[slot]}</Badge>
          <span>{item.platform}</span>
          {item.kind !== 'writeup' && item.kind !== 'setup' && <span>Difficulty {item.difficulty}/5</span>}
          <span>~{item.estMinutes} min</span>
          <WarningBadges item={item} />
        </div>
        <h3 className="dojo-item__title">{item.title}</h3>
        <p className="dojo-item__learn">{item.learn}</p>
      </div>
      <div className="dojo-item__actions">
        {strikeTwo ? (
          <ItemLink item={item} href={item.writeupUrl ?? writeupSearchUrl(item.title)} variant="primary">
            {item.writeupUrl ? 'Read writeup' : 'Find a writeup'}
          </ItemLink>
        ) : (
          <ItemLink item={item} variant="primary" />
        )}
        {checkIn ? (
          <Badge tone={checkIn.status === 'solved' ? 'success' : 'neutral'}>{statusLabel(item.kind, checkIn.status)}</Badge>
        ) : (
          <Button size="sm" variant="secondary" onClick={onCheckIn} aria-label={`Check in: ${item.title}`}>Check in</Button>
        )}
        {canReroll && (
          <Button size="sm" variant="ghost" icon={<Dices size={14} />} loading={rerolling} onClick={onReroll} aria-label={`Reroll: ${item.title}`}>
            Reroll
          </Button>
        )}
      </div>
    </li>
  )
}
