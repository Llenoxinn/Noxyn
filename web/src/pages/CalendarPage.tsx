import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { useClassSchedule, useTasks } from '../api/hooks'
import type { TaskItem } from '../api/types'
import { useToast } from '../components/ui'
import { NextIcon, PrevIcon, ShareIcon } from '../features/calendar/draw'
import { useMedia } from '../features/calendar/hooks'
import '../features/calendar/calendar.css'
import { DayList } from '../features/calendar/DayList'
import { MonthView } from '../features/calendar/MonthView'
import {
  STEP, blocksOf, clash, freeSlot, hoursOf, inboxOf, lengthOf, minutesOfDay, planFields, resizedLength, weekLabel, weekOf,
} from '../features/calendar/plan'
import type { Block, Spot } from '../features/calendar/plan'
import { Inbox, MiniMonth } from '../features/calendar/Rail'
import { TimeGrid } from '../features/calendar/TimeGrid'
import { useDrag } from '../features/calendar/useDrag'
import { usePlan } from '../features/calendar/usePlan'
import { addDays, addMonths, formatDayKey, slotsForDate, tasksByDay, timeToMinutes } from '../lib/calendar'
import type { DayKey } from '../lib/calendar'
import { todayKey } from '../lib/dates'
import { Sound } from '../lib/sound'
import { Button } from '../nx/Button'
import { Loading } from '../nx/icons'
import { Segmented } from '../nx/Segmented'
import { State } from '../nx/State'
import { useRegisterCommands } from '../shell/commandsRegistry'
import { useNow } from '../shell/useNow'

type View = 'day' | 'week' | 'month'

export function CalendarPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const clock = useNow()
  const today = todayKey(clock)
  const now = minutesOfDay(clock)

  // A phone opens on the day, a computer on the week; crossing that width switches, as in the prototype.
  const phone = !useMedia('(min-width: 761px)')
  const rail = useMedia('(min-width: 1181px)')
  const [chosen, setChosen] = useState<{ view: View; phone: boolean } | null>(null)
  const view: View = chosen && chosen.phone === phone ? chosen.view : phone ? 'day' : 'week'
  const setView = (next: View) => {
    setChosen({ view: next, phone })
    Sound.play('tap')
  }
  // The day being looked at; null follows today across midnight.
  const [picked, setPicked] = useState<DayKey | null>(null)
  const anchor = picked ?? today
  const go = (day: DayKey) => {
    setPicked(day === today ? null : day)
    Sound.play('flip')
  }

  const tasks = useTasks()
  const schedule = useClassSchedule()
  const save = usePlan()
  const all = useMemo(() => tasks.data ?? [], [tasks.data])
  const slots = useMemo(() => schedule.data ?? [], [schedule.data])
  const blocks = useMemo(() => blocksOf(all), [all])
  const inbox = useMemo(() => inboxOf(all), [all])
  const due = useMemo(() => tasksByDay(all.filter((t) => !t.completedAt)), [all])
  const done = useMemo(() => tasksByDay(all.filter((t) => t.completedAt)), [all])

  // The element to give the keyboard to once the change is on screen.
  const focus = useRef<string | null>(null)
  useEffect(() => {
    if (!focus.current) return
    const el = document.querySelector<HTMLElement>(focus.current)
    if (!el) return
    focus.current = null
    el.focus({ preventScroll: true })
  })

  const refuse = (name: string) => {
    Sound.play('no')
    toast({ message: `${name} already has that hour`, sub: 'Drop it on a free gap.', tone: 'danger' })
  }
  const put = (task: TaskItem, spot: Spot, length: number) => {
    Sound.play('done')
    save(task, planFields(spot, length), true)
  }
  const { drag, onPointerDown } = useDrag({
    clashAt: (day, start, end, skip) => clash(day, start, end, slots, blocks, skip),
    onDrop: (task, at) => put(task, at, at.length),
    onRefuse: refuse,
  })

  function fit(task: TaskItem, index: number) {
    const spot = freeSlot(lengthOf(task), clock, slots, blocks, task.id, task.dueAt)
    if (!spot) {
      Sound.play('no')
      // There may be a gap, only too late. The prototype has no words for either case.
      const later = freeSlot(lengthOf(task), clock, slots, blocks, task.id)
      toast({ message: later ? 'No free gap before it is due' : 'No free gap in the next seven days', sub: task.title, tone: 'danger' })
      return
    }
    const next = inbox[index + 1] ?? inbox[index - 1]
    focus.current = next ? `[data-in="${next.id}"] button` : `[data-plan="${task.id}"]`
    put(task, spot, lengthOf(task))
  }

  function unplan(b: Block) {
    Sound.play('undo')
    focus.current = `[data-in="${b.task.id}"] button`
    // The length stays with the task, as in the prototype.
    save(b.task, { plannedStartAt: null, estimateMinutes: b.end - b.start })
  }

  /** The keyboard's drag: arrows move half an hour or a day, Shift changes the length, Delete takes it off. */
  function onKey(e: KeyboardEvent<HTMLElement>, b: Block) {
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      return unplan(b)
    }
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    const length = b.end - b.start
    const delta = e.key === 'ArrowUp' ? -STEP : e.key === 'ArrowDown' ? STEP : 0
    if (e.shiftKey) {
      if (!delta) return
      const next = resizedLength(b.start, b.end + delta, length)
      if (next === length) return
      const taken = clash(b.day, b.start, b.start + next, slots, blocks, b.task.id)
      if (taken) return refuse(taken)
      return put(b.task, { day: b.day, start: b.start }, next)
    }
    const day = addDays(b.day, e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0)
    const start = delta ? Math.round((b.start + delta) / STEP) * STEP : b.start
    if (start < 7 * 60 || (delta && start + length > 22 * 60)) return
    const taken = clash(day, start, start + length, slots, blocks, b.task.id)
    if (taken) return refuse(taken)
    focus.current = `[data-d="${day}"] [data-plan="${b.task.id}"]`
    if (view === 'day' || !weekOf(anchor).includes(day)) setPicked(day)
    put(b.task, { day, start }, length)
  }

  const commands = useMemo(
    () => [
      { id: 'calendar.month', label: 'Calendar: month view', group: 'Calendar', keywords: ['grid'], run: () => setChosen({ view: 'month', phone }) },
      { id: 'calendar.week', label: 'Calendar: week view', group: 'Calendar', keywords: ['schedule'], run: () => setChosen({ view: 'week', phone }) },
      { id: 'calendar.day', label: 'Calendar: day view', group: 'Calendar', keywords: ['timeline', 'inbox', 'time block'], run: () => setChosen({ view: 'day', phone }) },
      { id: 'calendar.today', label: 'Calendar: jump to today', group: 'Calendar', run: () => setPicked(null) },
      { id: 'schedule.add', label: 'Add class to schedule', group: 'Create', keywords: ['timetable', 'lecture', 'lab'], run: () => navigate('/settings?addClass=1') },
    ],
    [navigate, phone],
  )
  useRegisterCommands(commands)

  if (tasks.isError || schedule.isError) return <State kind="asleep" on={[() => window.location.reload()]} />
  if (tasks.isPending || schedule.isPending) return <Loading />

  const week = weekOf(anchor)
  const days = view === 'day' ? [anchor] : week
  const away = view === 'week' ? !week.includes(today) : view === 'day' ? anchor !== today : anchor.slice(0, 7) !== today.slice(0, 7)
  const step = (dir: 1 | -1) => go(view === 'month' ? addMonths(anchor, dir) : addDays(anchor, dir * (view === 'day' ? 1 : 7)))
  const title = view === 'month' ? formatDayKey(anchor, 'MMMM yyyy') : view === 'day' ? formatDayKey(anchor, 'EEE d MMM') : weekLabel(week[0])
  const unit = view === 'month' ? 'Month' : view === 'day' ? 'Day' : 'Week'

  const inWeek = (day: DayKey) => week.includes(day)
  const classMinutes = week.reduce(
    (sum, day) => sum + slotsForDate(slots, day).reduce((n, s) => n + timeToMinutes(s.endTime) - timeToMinutes(s.startTime), 0),
    0,
  )
  const planned = blocks.filter((b) => inWeek(b.day)).reduce((sum, b) => sum + b.end - b.start, 0)
  const dueCount = week.reduce((sum, day) => sum + (due.get(day)?.length ?? 0), 0)

  const inboxPart = (
    <Inbox tasks={inbox} lifted={drag?.task.id} onGrab={(e, task) => onPointerDown(e, task, lengthOf(task))} onFit={fit} />
  )
  const sideRail = view === 'week' && rail

  const stepper = (
    <>
      <div className="step">
        <button type="button" className="ib2" aria-label={`${unit} before`} onClick={() => step(-1)}>
          <PrevIcon />
        </button>
        <button type="button" className="ib2" aria-label={`${unit} after`} onClick={() => step(1)}>
          <NextIcon />
        </button>
      </div>
      {away && (
        <Button variant="sec" onClick={() => go(today)}>
          {view === 'week' ? 'This week' : 'Today'}
        </Button>
      )}
    </>
  )
  // The prototype's phone header has no room for arrows outside the week, so there they sit under the page.
  const moveBelow = phone && view !== 'week'

  return (
    <>
      <header className="calhead">
        <h1 className="h2" aria-live="polite">{title}</h1>
        {!moveBelow && stepper}
        <span className="grow" />
        <Button variant="sec" onClick={() => navigate('/poster?kind=calendar')}>
          <ShareIcon /> Poster
        </Button>
        <Segmented<View>
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: 'day', label: 'Day' },
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
          ]}
        />
      </header>

      {view === 'month' ? (
        <MonthView
          focus={anchor}
          today={today}
          slots={slots}
          due={due}
          done={done}
          onFocus={(day) => setPicked(day)}
          onOpen={(day) => {
            setPicked(day === today ? null : day)
            setView('day')
          }}
        />
      ) : (
        <>
          <div className="calx">
            {sideRail && (
              <aside className="rail">
                <MiniMonth week={week} today={today} dueDays={new Set(due.keys())} onPick={go} />
                {inboxPart}
                <dl>
                  <div>
                    <dt>In class</dt>
                    <dd>{hoursOf(classMinutes)} h</dd>
                  </div>
                  <div>
                    <dt>Planned</dt>
                    <dd>{hoursOf(planned)} h</dd>
                  </div>
                  <div>
                    <dt>Due</dt>
                    <dd>{dueCount}</dd>
                  </div>
                </dl>
              </aside>
            )}
            <TimeGrid
              view={view}
              days={days}
              today={today}
              now={now}
              slots={slots}
              blocks={blocks}
              due={due}
              done={done}
              selected={anchor}
              onPick={view === 'week' ? go : undefined}
              drag={drag}
              onGrab={(e, b) => onPointerDown(e, b.task, b.end - b.start, b)}
              onKey={onKey}
              onUnplan={unplan}
            />
          </div>
        </>
      )}
      <div className="calbelow">
        {moveBelow && <div className="step">{stepper}</div>}
        {!rail && view !== 'month' && inboxPart}
        <DayList day={anchor} now={clock} slots={slots} tasks={[...(due.get(anchor) ?? []), ...(done.get(anchor) ?? [])]} />
      </div>
    </>
  )
}
