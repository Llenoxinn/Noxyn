import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, Ref } from 'react'
import { useClassSchedule, useNotes, useReviewStats } from '../../api/hooks'
import type { ReviewCard } from '../../api/types'
import { useToast } from '../../components/ui'
import { courseToken } from '../../design/themes'
import { formatManila, manilaDateKey } from '../../lib/dates'
import { focusIfLost } from '../../lib/focus'
import { Button } from '../../nx/Button'
import { Loading } from '../../nx/icons'
import { CourseMark } from '../../nx/Mark'
import { SecHead } from '../../nx/SecHead'
import { State } from '../../nx/State'
import { useNow } from '../../shell/useNow'
import { dur } from '../../shell/walk'
import { useNoteCards } from '../courses/useNoteCards'
import { useFocusTimer } from '../focus/FocusTimerContext'
import { ReviewSession } from '../review/ReviewSession'
import { classHoursOn } from '../today/todayModel'
import { examKey, useExamPlan, useSaveExamNotes } from './examApi'
import type { ExamPlan } from './examApi'
import { bubbles, countdown, gapDays } from './examWords'

const NO_COUNTS = { total: 0, byCourse: [], nextDueAt: null }

/** One exam: the time left, the notes it covers with a bubble a card, and where 50 minutes still fit. */
export function ExamPlanView({ taskId }: { taskId: number }) {
  const plan = useExamPlan(taskId)
  if (plan.isPending) return <Loading />
  if (!plan.data) return <State kind="asleep" on={[() => void plan.refetch()]} />
  return <Plan plan={plan.data} />
}

function Plan({ plan }: { plan: ExamPlan }) {
  const { task } = plan
  const qc = useQueryClient()
  const stats = useReviewStats()
  const timer = useFocusTimer()
  const now = useNow()
  const [session, setSession] = useState<ReviewCard[] | null>(null) // a snapshot, so a refetch never reshuffles it

  const sheet = useRef<HTMLHeadingElement>(null)
  const wasReviewing = useRef(false)
  useEffect(() => {
    if (!session && wasReviewing.current) focusIfLost(sheet.current) // the Back button is gone
    wasReviewing.current = session !== null
  }, [session])

  if (session) {
    return (
      <>
        {/* No course switcher: only this exam's cards. The numbers can fail without stopping the cards. */}
        <ReviewSession cards={session} counts={stats.isError ? NO_COUNTS : stats.data} course="" onCourse={() => {}} />
        <p className="xback">
          <Button
            variant="sec"
            onClick={() => {
              setSession(null)
              void qc.invalidateQueries({ queryKey: examKey })
            }}
          >
            Back to the exam plan
          </Button>
        </p>
      </>
    )
  }

  const id = courseToken(task.courseCode) ?? 'text'
  const due = plan.dueCards.length
  const left = task.dueAt ? countdown(task.dueAt, now) : null
  const studied = plan.focusMinutes > 0 ? ` You have studied ${dur(plan.focusMinutes)} for it.` : ''
  return (
    <div style={{ '--c': `var(--${id})`, '--onc': id === 'text' ? 'var(--bg)' : `var(--on-${id})` } as CSSProperties}>
      <header className="xhead">
        {task.courseCode && (
          <i>
            <CourseMark code={task.courseCode} size={84} />
          </i>
        )}
        <div>
          <p className="path">{task.courseCode ? `${task.courseCode.toLowerCase().replace(' ', '-')}/exam` : 'exam/'}</p>
          <h1>{task.title}</h1>
          <p>{task.dueAt ? `${formatManila(task.dueAt, 'EEE d MMM, HH:mm')}.${studied}` : `Give it a date in Tasks to see the time left.${studied}`}</p>
        </div>
        {left ? (
          <div className="xleft">
            <b>{left.big}</b>
            <span>
              <b>{left.words}</b>
              {left.exact && <small>{left.exact}</small>}
            </span>
          </div>
        ) : (
          task.dueAt && (
            <div className="xleft">
              <span>
                <b>It has started</b>
              </span>
            </div>
          )
        )}
        {due > 0 && (
          <div className="acts">
            <Button variant="pri" onClick={() => setSession(plan.dueCards)}>
              Review {due} {due === 1 ? 'card' : 'cards'}
            </Button>
          </div>
        )}
      </header>
      <div className="cols">
        <AnswerSheet plan={plan} heading={sheet} />
        <section aria-label="Gaps">
          <Gaps plan={plan} now={now} />
          <Button variant="sec" disabled={timer.state.phase !== 'idle'} onClick={() => timer.start({ focusMin: 50, breakMin: 10, courseCode: task.courseCode, taskId: task.id })}>
            {timer.state.phase === 'idle' ? 'Start 50 minutes now' : 'Focus timer is running'}
          </Button>
        </section>
      </div>
    </div>
  )
}

function Gaps({ plan, now }: { plan: ExamPlan; now: Date }) {
  const schedule = useClassSchedule()
  const slots = Array.isArray(schedule.data) ? schedule.data : []
  const { blocks, task } = plan
  const free = blocks.length
  if (!task.dueAt || free === 0) {
    return (
      <>
        <SecHead name="gaps/" />
        <p className="mut xnote">{task.dueAt ? 'No free time left to plan before the exam.' : 'With a date, this shows where 50 minutes still fit between your classes.'}</p>
      </>
    )
  }
  const today = manilaDateKey(now)
  const hours = (date: string) => classHoursOn(slots, date)
  return (
    <>
      <SecHead name="gaps/" note={`${free} ${free === 1 ? 'time' : 'times'} you are free for ${blocks[0].minutes} minutes`} />
      <ol className="xdays">
        {gapDays(blocks, task.dueAt).map((d) => (
          <li key={d.date} className={d.date === today ? 'now' : undefined}>
            <header>
              {formatManila(`${d.date}T12:00:00+08:00`, 'EEE')} <b>{Number(d.date.slice(8))}</b>
              {schedule.data && <small>{hours(d.date) > 0 ? `${hours(d.date)} h of class` : 'no class'}</small>}
            </header>
            {d.times.map((t) => (
              <p key={t}>
                <b>{t}</b> <small>{blocks[0].minutes} min</small>
              </p>
            ))}
            {d.exam && (
              <p className="day0">
                <b>{d.exam}</b> <small>the exam</small>
              </p>
            )}
          </li>
        ))}
      </ol>
      <p className="mut xnote">Clear of your classes. Only suggestions: nothing is added to your calendar.</p>
    </>
  )
}

function Bubbles({ cards, due }: { cards: number; due: number }) {
  const { total, known } = bubbles(cards, due)
  return (
    <span className="bub" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < known ? 'on' : undefined} />
      ))}
    </span>
  )
}

/** The notes to choose from, each with a bubble a card: filled in when you know it. */
function AnswerSheet({ plan, heading }: { plan: ExamPlan; heading: Ref<HTMLHeadingElement> }) {
  const { id: taskId, courseCode } = plan.task
  const saved = plan.noteIds
  const qc = useQueryClient()
  const notes = useNotes()
  const save = useSaveExamNotes(taskId)
  const { toast } = useToast()
  const [chosen, setChosen] = useState(saved)
  const [all, setAll] = useState(false)
  const list = Array.isArray(notes.data) ? notes.data : []
  const shown = all || !courseCode ? list : list.filter((n) => n.courseCode === courseCode || chosen.includes(n.id))
  const cards = useNoteCards(list.filter((n) => chosen.includes(n.id)))

  function toggle(id: number, on: boolean) {
    const next = on ? [...chosen, id] : chosen.filter((n) => n !== id)
    setChosen(next)
    save.mutate(next, {
      onError: () => {
        // Back to what the server last confirmed; an earlier quick click may have failed as well.
        setChosen(qc.getQueryData<ExamPlan>([...examKey, taskId])?.noteIds ?? saved)
        toast({ message: 'Could not save the notes for this exam', tone: 'danger' })
      },
    })
  }

  const about = (id: number, count: number | undefined, due: number) => {
    if (!chosen.includes(id)) return 'not on this exam'
    if (count === undefined || !saved.includes(id)) return ' '
    if (count === 0) return 'no cards yet'
    return due > 0 ? `${due} of ${count} ${count === 1 ? 'card' : 'cards'} due` : count === 1 ? 'its card is known' : `all ${count} known`
  }

  return (
    <section aria-label="Answer sheet">
      <SecHead name="answer-sheet/" ref={heading} note={plan.cards > 0 ? `${plan.cards - plan.dueCards.length} of ${plan.cards} ${plan.cards === 1 ? 'card' : 'cards'} known` : ''} />
      {notes.isError && (
        <p role="alert" className="mut">
          Could not load notes.
        </p>
      )}
      {plan.cards > 0 ? (
        <p className="xkey">
          <span>
            <span className="bub">
              <i className="on" />
            </span>
            you know it
          </span>
          <span>
            <span className="bub">
              <i />
            </span>
            due for review
          </span>
        </p>
      ) : (
        <p className="mut xnote">
          {notes.data && shown.length === 0
            ? `No notes${courseCode && !all ? ` for ${courseCode}` : ''} yet.`
            : saved.length === 0
              ? 'Tick the notes this exam covers to see their cards.'
              : 'These notes have no cards. Write Q: and A: lines in them to make some.'}
        </p>
      )}
      <ul className="xsheet">
        {shown.map((n) => {
          const on = chosen.includes(n.id)
          const due = plan.dueCards.filter((c) => c.noteId === n.id).length
          const count = cards.get(n.id)
          return (
            <li key={n.id}>
              <label className={on ? undefined : 'off'}>
                <input type="checkbox" aria-label={n.courseCode === courseCode ? n.title : `${n.title} (${n.courseCode})`} checked={on} onChange={(e) => toggle(n.id, e.target.checked)} />
                <span>
                  <b>{n.title}</b>
                  <small>{[n.courseCode === courseCode ? null : n.courseCode, about(n.id, count, due)].filter(Boolean).join(', ')}</small>
                </span>
              </label>
              {on && saved.includes(n.id) && count !== undefined && <Bubbles cards={Math.max(count, due)} due={due} />}
            </li>
          )
        })}
      </ul>
      {courseCode && list.some((n) => n.courseCode !== courseCode) && (
        <button type="button" className="lnk" aria-pressed={all} onClick={() => setAll(!all)}>
          Show notes from every course
        </button>
      )}
    </section>
  )
}
