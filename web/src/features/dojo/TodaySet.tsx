/** The practice page's daily set: pick a mode in the morning, then work through the frozen items. */
import { useState } from 'react'
import { Link } from 'react-router'
import { ExternalLink } from 'lucide-react'
import { useToast } from '../../components/ui'
import { SecHead } from '../../nx/SecHead'
import { Segmented } from '../../nx/Segmented'
import type { DojoDay, DojoDayItem, DojoItem, DojoMode, DojoPending } from './dojoApi'
import { useRerollDojo, useStartDojoDay } from './dojoApi'
import { CATEGORIES, CATEGORY_LABELS, MODES, statusLabel, writeupSearchUrl } from './dojoLib'
import { OutLink, Warnings } from './OutLink'

export function StartDay({ pending, children }: { pending: DojoPending; children?: React.ReactNode }) {
  const [mode, setMode] = useState<DojoMode>('solve')
  const [category, setCategory] = useState<string>(pending.suggestedCategory)
  const start = useStartDojoDay()
  const { toast } = useToast()

  return (
    <>
      <SecHead name={`today/${pending.suggestedCategory}`}>{children}</SecHead>
      <div className="vars">
        <p className="mut">
          Today is <b>{CATEGORY_LABELS[pending.suggestedCategory]}</b>. Pick a mode; the set stays fixed until Manila midnight.
        </p>
        <div>
          <Segmented label="Mode" value={mode} onChange={setMode} options={MODES.map((m) => ({ value: m.value, label: m.label }))} />
          <p className="mut">{MODES.find((m) => m.value === mode)?.hint}</p>
        </div>
        <label className="acts">
          <b>Category</b>
          <select className="inp" style={{ width: 'auto' }} value={category} onChange={(e) => setCategory(e.target.value)}>
            {[...CATEGORIES, 'review' as const].map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}{c === pending.suggestedCategory ? ' (today)' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="acts">
          <button
            type="button"
            className="btn pri"
            disabled={start.isPending}
            onClick={() =>
              start.mutate(
                { mode, category: category === pending.suggestedCategory ? undefined : category },
                { onError: () => toast({ message: "Could not start today's set.", tone: 'danger' }) },
              )
            }
          >
            Start today
          </button>
        </div>
      </div>
    </>
  )
}

export function DaySet({ day, onCheckIn, children }: { day: DojoDay; onCheckIn: (item: DojoItem) => void; children?: React.ReactNode }) {
  const reroll = useRerollDojo()
  const { toast } = useToast()
  const done = day.items.filter((i) => i.checkIn).length

  return (
    <>
      <SecHead name={`today/${day.category}`} note={`${done} of ${day.items.length} checked in`}>{children}</SecHead>
      {day.blockedBy.length > 0 && (
        <p className="mut" role="status">
          Every open {CATEGORY_LABELS[day.category]} item needs setup first: {day.blockedBy.join(', ')}. Tick them in{' '}
          <Link to="/settings#dojo">Settings</Link> once ready.
        </p>
      )}
      {day.items.length === 0 && <p className="mut">Nothing is due today. Rest, or override the category tomorrow.</p>}
      {day.items.map((entry) => (
        <Challenge
          key={entry.item.id}
          entry={entry}
          canReroll={!day.rerollUsed && !entry.checkIn && entry.slot !== 'setup'}
          rerolling={reroll.isPending}
          onReroll={() =>
            reroll.mutate(entry.item.id, {
              // The row you pressed is gone: put the keyboard on the one that took its place.
              onSuccess: (next) => {
                const added = next.items.find((n) => !day.items.some((o) => o.item.id === n.item.id))
                if (added) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-item="${CSS.escape(added.item.id)}"]`)?.focus())
              },
              onError: () => toast({ message: 'Nothing else fits that slot today.', tone: 'danger' }),
            })
          }
          onCheckIn={() => onCheckIn(entry.item)}
        />
      ))}
      {day.rerollUsed && <p className="mut">Today's reroll is used.</p>}
    </>
  )
}

function Challenge({ entry, canReroll, rerolling, onReroll, onCheckIn }: { entry: DojoDayItem; canReroll: boolean; rerolling: boolean; onReroll: () => void; onCheckIn: () => void }) {
  const { item, slot, checkIn } = entry
  // A challenge in the writeup slot is a two-strikes unlock: link to its writeup instead of the challenge.
  const strikeTwo = slot === 'writeup' && item.kind === 'challenge'
  // Writeups and setup steps have no difficulty to show.
  const level = item.kind === 'writeup' || item.kind === 'setup' ? 0 : item.difficulty
  const href = strikeTwo ? (item.writeupUrl ?? writeupSearchUrl(item.title)) : item.url
  // The line above already says "writeup open"; only a web search for one needs other words.
  const words = strikeTwo && !item.writeupUrl ? 'Find a writeup' : 'Open'
  const named = `${strikeTwo && item.writeupUrl ? 'Open writeup' : words}: ${item.title} (opens in a new tab)`

  return (
    <article className={checkIn ? 'chal isdone' : 'chal'} data-item={item.id} tabIndex={-1} aria-label={item.title}>
      <div className="lv" {...(level ? { role: 'img', 'aria-label': `Level ${level} of 5` } : { 'aria-hidden': true })}>
        {[5, 4, 3, 2, 1].map((l) => <i key={l} className={l <= level ? 'on' : ''} />)}
      </div>
      <div>
        <small>
          {item.platform}, about {item.estMinutes} min
          {slot !== 'challenge' && !strikeTwo && `, ${slot}`}
          {strikeTwo && (
            <>
              , <b className="t-soon">writeup open</b>
            </>
          )}
          <Warnings item={item} />
        </small>
        <h3>
          {checkIn ? (
            // The row has no buttons once checked in: the title keeps the page one click away.
            <OutLink item={item} href={href} aria-label={named} style={{ color: 'inherit', textDecoration: 'inherit' }}>{item.title}</OutLink>
          ) : (
            item.title
          )}
        </h3>
        <p>{item.learn}</p>
      </div>
      {checkIn ? (
        <span className={checkIn.status === 'solved' ? 't-done' : 't-time'}>{checkIn.status === 'skipped' ? 'skipped' : statusLabel(item.kind, checkIn.status).toLowerCase()}</span>
      ) : (
        <div className="acts">
          {canReroll && (
            <button type="button" className="btn ghost sm" disabled={rerolling} onClick={onReroll} aria-label={`Reroll: ${item.title}`}>
              Reroll
            </button>
          )}
          <OutLink item={item} href={href} className="btn sec sm" aria-label={named}>
            <ExternalLink className="lu" size={14} aria-hidden="true" /> {words}
          </OutLink>
          <button type="button" className="btn pri sm" onClick={onCheckIn} aria-label={`Check in: ${item.title}`}>Check in</button>
        </div>
      )}
    </article>
  )
}
