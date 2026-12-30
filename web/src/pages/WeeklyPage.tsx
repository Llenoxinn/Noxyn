/** Weekly review: look back at one week and plan the next. */
import { useMemo } from 'react'
import type { CSSProperties } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { useClassSchedule, useSemester, useTasks } from '../api/hooks'
import { TaskSheet } from '../components/TaskSheet'
import { courseToken } from '../design/themes'
import { NextIcon, PrevIcon } from '../features/calendar/draw'
import { kindOf } from '../features/tasks/groups'
import { TaskList } from '../features/tasks/TaskList'
import { useRowActions } from '../features/tasks/useRowActions'
import { weekOf } from '../features/today/todayModel'
import { useTodayActions } from '../features/today/useTodayActions'
import { useWeeklyReview } from '../features/weekly/weeklyApi'
import type { WeeklyReview } from '../features/weekly/weeklyApi'
import '../features/weekly/weekly.css'
import { heroLines, moveWords, weekNumber } from '../features/weekly/weekWords'
import { formatManila } from '../lib/dates'
import { roundHours } from '../lib/schedule'
import { Button } from '../nx/Button'
import { Loading } from '../nx/icons'
import { CourseMark } from '../nx/Mark'
import { SecHead } from '../nx/SecHead'
import { State } from '../nx/State'
import { DoneRow } from '../nx/TaskRow'
import { Week } from '../nx/viz/Week'
import { useNow } from '../shell/useNow'
import { dur } from '../shell/walk'

/** Noon Manila on a "yyyy-MM-dd" date, so formatting and adding days never slip to another day. */
const noon = (date: string) => Date.parse(`${date}T12:00:00+08:00`)
const shift = (date: string, days: number) => formatManila(noon(date) + days * 86_400_000, 'yyyy-MM-dd')
/** "1 to 7 Mar", or "30 Mar to 5 Apr". */
const span = (from: string, to: string) => `${formatManila(noon(from), from.slice(0, 7) === to.slice(0, 7) ? 'd' : 'd MMM')} to ${formatManila(noon(to), 'd MMM')}`

/** /weekly?week=2026-03-02 (any date in the week). */
export function WeeklyPage() {
  const [params, setParams] = useSearchParams()
  const week = useWeeklyReview(params.get('week') ?? undefined)
  const data = week.data
  const go = (days: number) => data && setParams({ week: shift(data.weekStart, days) }, { replace: true })

  if (week.isError && !data) {
    // A date the server cannot read is the link's fault, not the server's.
    if (week.error instanceof ApiError && week.error.status === 400) return <State kind="week" />
    return <State kind="asleep" on={[() => void week.refetch()]} />
  }
  return (
    <>
      <header className="calhead wkhead">
        <h1 className="h2">{data ? span(data.weekStart, data.weekEnd) : 'Weekly review'}</h1>
        <div className="step">
          <button type="button" className="ib2" aria-label="Week before" disabled={!data} onClick={() => go(-7)}>
            <PrevIcon />
          </button>
          <button type="button" className="ib2" aria-label="Week after" disabled={!data} onClick={() => go(7)}>
            <NextIcon />
          </button>
        </div>
        {params.has('week') && (
          <Button variant="sec" onClick={() => setParams({}, { replace: true })}>
            This week
          </Button>
        )}
      </header>
      {data ? <Review data={data} /> : <Loading />}
    </>
  )
}

function Review({ data }: { data: WeeklyReview }) {
  const now = useNow()
  const navigate = useNavigate()
  const actions = useRowActions(now)
  const { moveLate } = useTodayActions(now)
  const semester = useSemester()
  const schedule = useClassSchedule()
  const tasks = useTasks({ status: 'all' })
  const { finished, slipped, study, cardsDue, nextWeek } = data

  const first = nextWeek[0].date
  const last = nextWeek[nextWeek.length - 1].date
  const picture = useMemo(
    () => weekOf(Array.isArray(schedule.data) ? schedule.data : [], Array.isArray(tasks.data) ? tasks.data : [], new Date(noon(first))),
    [schedule.data, tasks.data, first],
  )
  const [one, two] = heroLines(finished.length, slipped.length)
  const number = semester.data && weekNumber(data.weekStart, semester.data)
  const classHours = roundHours(nextWeek.reduce((sum, d) => sum + d.classHours, 0))
  const cards = `${cardsDue} ${cardsDue === 1 ? 'card is' : 'cards are'} waiting, ${data.cardsDueByNextWeek} by ${formatManila(noon(last), 'EEE d MMM')}.`

  return (
    <>
      <div className="cols">
        <section className="hero">
          {number && <p className="path">{number}</p>}
          <h2>
            {one}
            <br />
            {two}
          </h2>
          <p>
            {study.totalMinutes > 0 ? `${dur(study.totalMinutes)} of focus.` : 'No focus time.'} {cards}
          </p>
          <div className="acts">
            {slipped.length > 0 && (
              <Button
                variant="ink"
                onClick={() => {
                  // The button goes away with the slipped tasks: keep the keyboard on the page.
                  document.getElementById('main')?.focus({ preventScroll: true })
                  void moveLate(slipped)
                }}
              >
                {moveWords(slipped.length)}
              </Button>
            )}
            {cardsDue > 0 && (
              <Button variant={slipped.length > 0 ? 'sec' : 'ink'} onClick={() => navigate('/review')}>
                Review {cardsDue} {cardsDue === 1 ? 'card' : 'cards'}
              </Button>
            )}
          </div>
        </section>
        <section className="wk">
          <SecHead name="coming/" note={`${span(first, last)}, ${classHours} h of class`}>
            <Link className="lnk" to="/calendar">
              Open calendar
            </Link>
          </SecHead>
          <Week classes={picture.classes} plans={picture.plans} due={picture.due} label={picture.label} width={560} height={230} />
          <div className="wkd">
            {picture.days.map((d) => (
              <span key={d.name}>
                {d.name} <b>{d.date}</b>
              </span>
            ))}
          </div>
        </section>
      </div>
      <div className="cols three">
        <section>
          <div role="region" aria-label="Slipped">
            <SecHead name="slipped/" note={slipped.length || ''} />
            {slipped.length > 0 ? <TaskList tasks={slipped} now={now} actions={actions} /> : <p className="mut">Everything due this week got done.</p>}
          </div>
          <div className="wkgap" />
          <div role="region" aria-label="Finished">
            <SecHead name="finished/" note={finished.length || ''} />
            {finished.length > 0 ? (
              <ul className="tasks">
                {finished.map((t) => (
                  <DoneRow key={t.id} task={{ ...t, kind: kindOf(t) }} when="EEE d, HH:mm" onUndo={() => actions.setDone(t, false)} />
                ))}
              </ul>
            ) : (
              <p className="mut">Nothing finished this week.</p>
            )}
          </div>
        </section>
        <section aria-label="Due next">
          <SecHead name="due-next/" note={nextWeek.reduce((sum, d) => sum + d.tasks.length, 0) || ''} />
          <ul className="wkdays">
            {nextWeek.map((d) => (
              <li key={d.date}>
                <b>
                  {formatManila(noon(d.date), 'EEE d')}
                  <small>{d.classHours > 0 ? `${roundHours(d.classHours)} h class` : 'no class'}</small>
                </b>
                <div>
                  {d.tasks.map((t) => (
                    <p key={t.id}>
                      <CourseMark code={t.courseCode} size={14} />
                      <span>{t.title}</span>
                      {t.dueAt && <time dateTime={t.dueAt}>{formatManila(t.dueAt, 'HH:mm')}</time>}
                    </p>
                  ))}
                  {d.tasks.length === 0 && <p className="mut">Nothing due</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section aria-label="Studied">
          <SecHead name="studied/" note={study.totalMinutes > 0 ? dur(study.totalMinutes) : ''} />
          {study.byCourse.length === 0 ? <p className="mut">No focus time this week.</p> : <Studied byCourse={study.byCourse} />}
        </section>
      </div>
      <TaskSheet open={actions.editing !== undefined} onClose={() => actions.setEditing(undefined)} task={actions.editing} />
    </>
  )
}

/** The week's focus time as one bar, a course a layer, with the numbers under it. */
function Studied({ byCourse }: { byCourse: WeeklyReview['study']['byCourse'] }) {
  return (
    <>
      <div className="strata" aria-hidden="true">
        {byCourse.map(({ courseCode, minutes }) => {
          const id = courseToken(courseCode)
          return (
            <i key={courseCode ?? ''} style={{ '--m': minutes, '--c': id ? `var(--${id})` : 'var(--strong)', '--onc': id ? `var(--on-${id})` : 'var(--text)' } as CSSProperties}>
              <CourseMark code={courseCode} size={14} color="currentColor" />
            </i>
          )
        })}
      </div>
      <ul className="bycourse">
        {byCourse.map(({ courseCode, minutes }) => (
          <li key={courseCode ?? ''}>
            {courseCode ? (
              <Link to={`/courses/${encodeURIComponent(courseCode)}`}>
                <CourseMark code={courseCode} />
                <b>{courseCode}</b>
                <span>{dur(minutes)}</span>
              </Link>
            ) : (
              <span className="nolink">
                <b>No course</b>
                <span>{dur(minutes)}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
