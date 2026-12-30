/** The prototype's V.today(): the hero, the week, today, later and practice, and its quiet days. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { keys, useClassSchedule, useCompleteTask, useNotes, useReviewStats, useSemester, useSemesterCourses, useTasks } from '../api/hooks'
import type { TaskItem } from '../api/types'
import { TaskSheet } from '../components/TaskSheet'
import { useDojoStats, useDojoToday, isDojoDay } from '../features/dojo/dojoApi'
import { useFocusTimer } from '../features/focus/FocusTimerContext'
import { last7Range } from '../features/focus/focusLib'
import { useFocusSessions } from '../features/today/todayApi'
import { classesOn, dateKey, focusBlocks, heroOf, shortTitle, splitTasks, streakDays, things, weekOf } from '../features/today/todayModel'
import '../features/today/today.css'
import { useTodayActions } from '../features/today/useTodayActions'
import { OverdueTriageBar } from '../features/tasks/OverdueTriageBar'
import { useTaskActions } from '../features/tasks/useTaskActions'
import { formatManila, startOfManilaDay } from '../lib/dates'
import { numberWord } from '../lib/words'
import { FuseButton } from '../nx/FuseButton'
import { Loading } from '../nx/icons'
import { SecHead } from '../nx/SecHead'
import { State } from '../nx/State'
import { DoneRow, TaskRow } from '../nx/TaskRow'
import type { RowTask } from '../nx/TaskRow'
import { Belt } from '../nx/viz/Belt'
import { City } from '../nx/viz/City'
import { beltCrop } from '../nx/viz/geometry'
import { Piles } from '../nx/viz/Piles'
import { Week } from '../nx/viz/Week'
import { useShell } from '../shell/ShellContext'
import { useNow } from '../shell/useNow'
import { dur } from '../shell/walk'

const rowOf = (t: TaskItem): RowTask => ({ ...t, kind: t.seriesId ? 'weekly' : t.type === 'other' ? 'task' : t.type })
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** A break, a first run and a free day change the whole page, so it waits for the data that tells them apart. */
export function TodayPage() {
  const now = useNow()
  const tasks = useTasks({ status: 'all' })
  const schedule = useClassSchedule()
  const semester = useSemester()
  const courses = useSemesterCourses()
  const { openTaskSheet } = useShell()
  const navigate = useNavigate()
  const focusOn = useFocusOn()
  const all = useMemo(() => (Array.isArray(tasks.data) ? tasks.data : []), [tasks.data])
  const slots = useMemo(() => (Array.isArray(schedule.data) ? schedule.data : []), [schedule.data])
  const split = useMemo(() => splitTasks(all, now), [all, now])

  if (tasks.isPending || schedule.isPending || courses.isPending) return <Loading />
  // A failed refetch keeps what was already there: only a page with nothing to show has crashed.
  if ((tasks.isError && !tasks.data) || (schedule.isError && !schedule.data)) return <State kind="crash" on={[() => window.location.reload()]} />

  const today = dateKey(now)
  if (all.length === 0) return <State kind="first" courses={courses.data?.length ?? 0} on={[openTaskSheet]} />
  const { startDate: start, endDate: end } = semester.data ?? {}
  const before = !!start && today < start
  const day = { now, all, split, slots }
  if (before || (end && today > end))
    return (
      <Day {...day} onBreak>
        <Break
          now={now}
          start={before ? start : null}
          end={before ? (end ?? null) : null}
          codes={(courses.data ?? []).map((c) => c.code)}
          classes={slots.filter((s) => !s.endDate || s.endDate >= today).map((s) => s.courseCode)}
          open={split.late.length + split.today.length}
          undated={split.undated.length}
        />
      </Day>
    )
  // A day with nothing on it: nothing carried over, nothing due and nothing ticked off.
  if (!split.late.length && !split.today.length && !split.done.length) {
    const next = split.later[0]
    if (!classesOn(slots, today).length) {
      const free = <State kind="weekend" day={formatManila(now, 'EEEE')} on={[openTaskSheet]} />
      if (next) return <Day {...day}>{free}</Day>
      // The state fills the page; work with no date still gets its way in, under it.
      return (
        <>
          {free}
          <NoDate count={split.undated.length} className="mut under-state" />
        </>
      )
    }
    if (next)
      return (
        <Day {...day}>
          <State
            kind="clear"
            next={shortTitle(next.title)}
            when={formatManila(next.dueAt as string, 'EEE HH:mm')}
            on={[
              () => {
                focusOn(next)
                navigate('/focus')
              },
              openTaskSheet,
            ]}
          />
        </Day>
      )
  }
  return <Day {...day} />
}

/** Starts a 25 minute block on a task. A block already running stays as it is. */
function useFocusOn() {
  const timer = useFocusTimer()
  return (t: TaskItem) => timer.start({ focusMin: 25, breakMin: 5, courseCode: t.courseCode, taskId: t.id })
}

interface DayProps {
  now: Date
  all: TaskItem[]
  split: ReturnType<typeof splitTasks>
  slots: Parameters<typeof heroOf>[1]
  /** Stands where the hero does (a quiet day), or above everything (a break). */
  children?: ReactNode
  onBreak?: boolean
}

/** The task lists and what can be done with them, on a normal day, a quiet one and in a break. */
function Day({ now, all, split, slots, children, onBreak }: DayProps) {
  const { late, today, later, done, undated } = split
  const navigate = useNavigate()
  const complete = useCompleteTask()
  const { setDone, reschedule } = useTaskActions()
  const actions = useTodayActions(now)
  const focusOn = useFocusOn()
  const [openRow, setOpenRow] = useState<number | null>(null)
  const [editing, setEditing] = useState<TaskItem>()
  const [showLate, setShowLate] = useState(false)
  const hero = heroOf(today, slots, now)
  const week = weekOf(slots, all, now)
  const next = today[0]
  const qc = useQueryClient()

  /** Ticks or unticks at once, so a row never flashes back while the answer is on its way. */
  async function tick(t: TaskItem, completed: boolean) {
    // An older answer still on its way would bring the row back.
    await qc.cancelQueries({ queryKey: keys.tasks })
    const completedAt = completed ? new Date().toISOString() : null
    qc.setQueriesData<TaskItem[]>({ queryKey: keys.tasks }, (list) => list?.map((x) => (x.id === t.id ? { ...x, completedAt } : x)))
    complete.mutate({ id: t.id, completed }, { onError: () => void qc.invalidateQueries({ queryKey: keys.tasks }) })
  }

  // Undo takes its own button with it: the keyboard goes to the task that came back.
  const comeBack = useRef<number>(null)
  useLayoutEffect(() => {
    const box = document.querySelector<HTMLElement>(`.task:not(.was)[data-id="${comeBack.current}"] .box`)
    if (!box) return
    comeBack.current = null
    box.focus({ preventScroll: true })
  })

  const toPage = () => document.getElementById('main')?.focus({ preventScroll: true })

  /** A row that is leaving would take the keyboard with it: hand it to the neighbour first. */
  function leaving(id: number) {
    const li = document.activeElement?.closest(`li.task[data-id="${id}"]`)
    if (!li) return
    const near = (li.nextElementSibling ?? li.previousElementSibling)?.querySelector<HTMLElement>('.box')
    if (near) near.focus({ preventScroll: true })
    else toPage()
  }

  const row = (t: TaskItem) => (
    <TaskRow
      key={t.id}
      task={rowOf(t)}
      now={now}
      open={openRow === t.id}
      onMore={(open) => setOpenRow(open ? t.id : null)}
      onDone={() => {
        leaving(t.id)
        void tick(t, true)
      }}
      onFocus={() => {
        focusOn(t)
        navigate('/focus')
      }}
      onLater={(days) => {
        leaving(t.id)
        void actions.later(t, days)
      }}
      onEdit={() => setEditing(t)}
      onDelete={() => {
        leaving(t.id)
        void actions.drop(t)
      }}
    />
  )

  const carriedOver = late.length > 0 && (
    <>
      <div className="late">
        <b>
          {/* Looks like the prototype's words; pressing it lists the late tasks with their own actions. */}
          <button type="button" aria-expanded={showLate} style={{ textDecoration: 'none', color: 'inherit' }} onClick={() => setShowLate((v) => !v)}>
            {late.length} carried over
          </button>
        </b>
        <span>{late.map((t) => t.title).join(', ')}</span>
        <button
          type="button"
          onClick={() => {
            // This line goes away with the late work: keep the keyboard on the page.
            toPage()
            void actions.moveLate(late)
          }}
        >
          Move to today
        </button>
      </div>
      {showLate && (
        <>
          <ul className="tasks">{late.map(row)}</ul>
          <OverdueTriageBar tasks={late} now={now} onReschedule={(list, dueAt, label) => void reschedule(list, dueAt, label)} />
        </>
      )}
    </>
  )

  const todayList = (
    <>
      <SecHead name="today/" note={today.length} />
      {today.length ? <ul className="tasks">{today.map(row)}</ul> : <p className="mut">Nothing left. Suspicious.</p>}
      {done.length > 0 && (
        <>
          <SecHead name="done-today/" note={done.length} />
          <ul className="tasks">
            {done.map((t) => (
              <DoneRow
                key={t.id}
                task={rowOf(t)}
                onUndo={() => {
                  comeBack.current = t.id
                  void tick(t, false)
                }}
              />
            ))}
          </ul>
        </>
      )}
    </>
  )

  const laterList = (
    <section>
      <SecHead name="later/" note={later.length} />
      <ul className="tasks">{later.slice(0, 4).map(row)}</ul>
      <NoDate count={undated.length} />
    </section>
  )

  const sheet = <TaskSheet open={editing !== undefined} onClose={() => setEditing(undefined)} task={editing} />

  if (onBreak)
    return (
      <>
        {children}
        {late.length > 0 || today.length > 0 || later.length > 0 || done.length > 0 ? (
          <div className="cols">
            <section>
              {carriedOver}
              {todayList}
            </section>
            {laterList}
          </div>
        ) : (
          // Only work with no date: the link alone, not two empty lists.
          undated.length > 0 && (
            <div className="cols one">
              <section>
                <NoDate count={undated.length} />
              </section>
            </div>
          )
        )}
        {sheet}
      </>
    )

  return (
    <>
      <div className="cols">
        {children ?? (
          <section className="hero">
            <p className="path">{formatManila(now, 'EEE d MMM, HH:mm')}</p>
            <h1>
              {hero.lines[0]}
              <br />
              {hero.lines[1]}
            </h1>
            {hero.sub && <p>{hero.sub}</p>}
            <div className="acts">
              {next ? (
                <>
                  <Link className="btn ink" to="/focus" onClick={() => focusOn(next)}>
                    Focus on {shortTitle(next.title)}
                  </Link>
                  <FuseButton
                    key={next.id}
                    className="btn sec"
                    done="Done"
                    onEnd={() => {
                      // The hero moves on to the next task with a new button.
                      if (document.activeElement?.closest('.hero .acts')) toPage()
                      setDone(next, true)
                    }}
                  >
                    Mark it done
                  </FuseButton>
                </>
              ) : (
                <Link className="btn ink" to="/poster">
                  Make a poster of it
                </Link>
              )}
            </div>
            {carriedOver}
          </section>
        )}
        <section className="wk">
          <SecHead name="week/" note={week.note}>
            <Link className="lnk" to="/weekly">
              Look back
            </Link>
            <Link className="lnk" to="/calendar">
              Open calendar
            </Link>
          </SecHead>
          <Week classes={week.classes} plans={week.plans} due={week.due} label={week.label} width={560} height={260} />
          <div className="wkd">
            {week.days.map((d) => (
              <span key={d.name} className={d.today ? 'on' : ''}>
                {d.name} <b>{d.date}</b>
              </span>
            ))}
          </div>
        </section>
      </div>
      <div className={children ? 'cols' : 'cols three'}>
        {!children && <section>{todayList}</section>}
        {laterList}
        <Practice now={now} />
      </div>
      {sheet}
    </>
  )
}

/** Open tasks with no date are on no list here: how many, and the way to them. */
function NoDate({ count, className = 'mut' }: { count: number; className?: string }) {
  if (!count) return null
  return (
    <p className={className}>
      <Link className="lnk" to="/tasks">
        {count} with no date
      </Link>
    </p>
  )
}

function Practice({ now }: { now: Date }) {
  const review = useReviewStats()
  const stats = useDojoStats()
  const dojo = useDojoToday()
  const dayStart = startOfManilaDay(now).getTime()
  const range = useMemo(() => last7Range(new Date(dayStart)), [dayStart])
  const focus = useFocusSessions(range)

  const due = review.data?.total ?? 0
  const streak = stats.data?.streak ?? 0
  const days = streakDays(Array.isArray(stats.data?.heatmap) ? stats.data.heatmap : [], streak, now)
  const items = isDojoDay(dojo.data) ? dojo.data.items : []
  const blocks = focusBlocks(Array.isArray(focus.data) ? focus.data : [], now)
  const minutes = blocks.reduce((sum, b) => sum + b.minutes, 0)
  const todayBlocks = blocks.filter((b) => b.day === 'today').length

  return (
    <section>
      <SecHead name="practice/" />
      <ul className="prac">
        <li>
          <Link to="/review">
            <span>
              <Piles boxes={review.data?.boxes ?? [0, 0, 0, 0, 0]} width={230} height={120} />
            </span>
            <span>
              <b>{due} to review</b>
              {due > 0 && <small>about {plural(Math.max(1, Math.round((due * 9) / 14)), 'minute')}</small>}
            </span>
            <em>Start</em>
          </Link>
        </li>
        <li>
          <Link to="/dojo">
            <span>
              <Belt days={days} crop={beltCrop(days.length)} />
            </span>
            <span>
              <b>Day {streak} on the mat</b>
              {items.length > 0 && (
                <small>
                  {items.filter((i) => !i.checkIn).length} of {items.length} left today
                </small>
              )}
            </span>
            <em>Bow in</em>
          </Link>
        </li>
        <li>
          <Link to="/focus">
            <span>
              <City blocks={blocks} width={230} height={120} />
            </span>
            <span>
              <b>{minutes ? dur(minutes) : '0 m'} in 7 days</b>
              <small>{plural(todayBlocks, 'block')} today</small>
            </span>
            <em>Focus</em>
          </Link>
        </li>
      </ul>
    </section>
  )
}

/** No classes until the next semester starts: the cards left, and what to get ready. */
function Break({ now, start, end, codes, classes, open, undated }: { now: Date; start: string | null; end: string | null; codes: string[]; classes: string[]; open: number; undated: number }) {
  const navigate = useNavigate()
  const review = useReviewStats()
  const notes = useNotes()
  const due = review.data?.total ?? 0
  const day = (key: string, pattern: string) => formatManila(`${key}T12:00:00+08:00`, pattern)
  const timed = codes.filter((c) => classes.includes(c)).length
  // Whether the courses were looked over is nowhere in the data, so that step stays open.
  const steps: [string, string, boolean, string][] = [
    ['Set the semester dates', !start ? 'not set' : end ? `${day(start, 'd MMM')} to ${day(end, 'd MMM yyyy')}` : day(start, 'd MMM yyyy'), !!start && !!end, '/settings'],
    [`Check your ${codes.length} courses`, 'icons, colours and titles', false, '/settings'],
    ['Add class times', `${timed} of ${codes.length} courses`, codes.length > 0 && timed === codes.length, '/settings'],
    ['Bring in last semester notes', 'optional', (Array.isArray(notes.data) ? notes.data : []).some((n) => codes.includes(n.courseCode)), '/notes'],
  ]
  return (
    <div className="cols">
      <section className="hero">
        <p className="path">{formatManila(now, 'EEE d MMM')}</p>
        <h1>
          {due ? (
            <>
              {numberWord(due)} card{due === 1 ? '' : 's'},
              <br />
              then you're free.
            </>
          ) : open ? (
            <>
              {things(open)} left
              <br />
              tonight.
            </>
          ) : undated ? (
            <>
              Nothing due.
              <br />
              Suspicious.
            </>
          ) : (
            <>
              All done.
              <br />
              Go outside.
            </>
          )}
        </h1>
        <p>{start ? `No classes until ${day(start, 'EEE d MMM')}.` : 'No classes on the calendar.'}</p>
        {due > 0 && (
          <div className="acts">
            <Link className="btn ink" to="/review">
              Start review
            </Link>
          </div>
        )}
      </section>
      <section>
        <SecHead name="get-ready/" note={`${steps.filter((s) => s[2]).length} of ${steps.length}`} />
        <ul className="tasks">
          {steps.map(([title, sub, isDone, to]) => (
            <li key={title} className={isDone ? 'task isdone' : 'task'}>
              <button type="button" className={isDone ? 'box on' : 'box'} aria-label={isDone ? `${title}, done` : title} onClick={() => navigate(to)} />
              <div>
                <b>{title}</b>
                <small>{sub}</small>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
