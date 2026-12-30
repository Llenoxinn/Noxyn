import { useQueryClient } from '@tanstack/react-query'
import { Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNotes, useReviewStats } from '../../api/hooks'
import type { ReviewCard } from '../../api/types'
import { Button, Card, Checkbox, EmptyState, Skeleton, useToast } from '../../components/ui'
import { formatManila } from '../../lib/dates'
import { focusIfLost } from '../../lib/focus'
import { formatMinutes } from '../focus/focusLib'
import { useFocusTimer } from '../focus/FocusTimerContext'
import { ReviewSession } from '../review/ReviewSession'
import { examCountdown } from './countdown'
import { examKey, useExamPlan, useSaveExamNotes } from './examApi'
import type { ExamPlan } from './examApi'
import './exam.css'

/** One exam: countdown, the notes to study, their due cards and suggested focus blocks. */
export function ExamPlanView({ taskId }: { taskId: number }) {
  const plan = useExamPlan(taskId)
  if (plan.isPending) return <Skeleton height="12rem" />
  if (plan.isError) return <EmptyState title="Could not load this exam" description="It may have been deleted, or the local API is not running." />
  return <Plan plan={plan.data} />
}

function Plan({ plan }: { plan: ExamPlan }) {
  const { task } = plan
  const qc = useQueryClient()
  const stats = useReviewStats()
  const timer = useFocusTimer()
  const [session, setSession] = useState<ReviewCard[] | null>(null) // a snapshot, so a refetch never reshuffles it
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  const cardsHeading = useRef<HTMLHeadingElement>(null)
  const wasReviewing = useRef(false)
  useEffect(() => {
    if (!session && wasReviewing.current) focusIfLost(cardsHeading.current) // the Back button is gone
    wasReviewing.current = session !== null
  }, [session])

  if (session) {
    return (
      <>
        <ReviewSession cards={session} stats={stats.data} counts={stats.data} course={task.courseCode ?? ''} onCourse={() => {}} />
        <Button
          variant="ghost"
          onClick={() => {
            setSession(null)
            void qc.invalidateQueries({ queryKey: examKey })
          }}
        >
          Back to the exam plan
        </Button>
      </>
    )
  }

  const due = plan.dueCards.length
  return (
    <div className="exam">
      <Card>
        <p className="exam__count">{task.dueAt ? examCountdown(task.dueAt, now) : 'No date yet'}</p>
        <p className="exam__muted">
          {task.dueAt ? formatManila(task.dueAt, 'EEEE, MMMM d, h:mm a') : 'Give the exam task a due date to see a countdown and focus blocks.'}
          {plan.focusMinutes > 0 && ` · ${formatMinutes(plan.focusMinutes)} studied so far`}
        </p>
      </Card>

      <NotePicker key={task.id} taskId={task.id} courseCode={task.courseCode} saved={plan.noteIds} />

      <Card role="region" aria-labelledby="exam-cards" className="exam__section">
        <h2 id="exam-cards" ref={cardsHeading} tabIndex={-1}>Cards to review</h2>
        <p className="exam__muted">
          {plan.noteIds.length === 0
            ? 'Choose the notes this exam covers to see their cards.'
            : plan.cards === 0
              ? 'These notes have no cards. Write Q: and A: lines in them to make some.'
              : `${due} of ${plan.cards} ${plan.cards === 1 ? 'card is' : 'cards are'} due now.`}
        </p>
        {due > 0 && <Button variant="primary" onClick={() => setSession(plan.dueCards)}>Review {due} {due === 1 ? 'card' : 'cards'}</Button>}
      </Card>

      <Card role="region" aria-labelledby="exam-blocks" className="exam__section">
        <h2 id="exam-blocks">Suggested focus blocks</h2>
        {plan.blocks.length === 0 ? (
          <p className="exam__muted">No days left before the exam to plan.</p>
        ) : (
          <>
            <p className="exam__muted">One a day in the last week, two a day in the last three days, clear of your classes. They are only suggestions; nothing is added to your calendar.</p>
            <ul className="exam__blocks">
              {plan.blocks.map((b) => (
                <li key={b.startAt}>
                  <span>{formatManila(b.startAt, 'EEE, MMM d')}</span>
                  <span>{formatManila(b.startAt, 'h:mm a')} · {b.minutes} min</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <Button
          icon={<Play size={16} />}
          disabled={timer.state.phase !== 'idle'}
          onClick={() => timer.start({ focusMin: 50, breakMin: 10, courseCode: task.courseCode, taskId: task.id })}
        >
          {timer.state.phase === 'idle' ? 'Start 50 minutes now' : 'Focus timer is running'}
        </Button>
      </Card>
    </div>
  )
}

function NotePicker({ taskId, courseCode, saved }: { taskId: number; courseCode: string | null; saved: number[] }) {
  const qc = useQueryClient()
  const notes = useNotes()
  const save = useSaveExamNotes(taskId)
  const { toast } = useToast()
  const [chosen, setChosen] = useState(saved)
  const [all, setAll] = useState(false)
  const list = Array.isArray(notes.data) ? notes.data : []
  const shown = all || !courseCode ? list : list.filter((n) => n.courseCode === courseCode || chosen.includes(n.id))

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

  return (
    <Card role="region" aria-labelledby="exam-notes" className="exam__section">
      <h2 id="exam-notes">Notes it covers</h2>
      {notes.isError && <p role="alert" className="exam__muted">Could not load notes.</p>}
      {notes.data && shown.length === 0 && <p className="exam__muted">No notes{courseCode && !all ? ` for ${courseCode}` : ''} yet.</p>}
      <ul className="exam__notes">
        {shown.map((n) => (
          <li key={n.id}>
            <Checkbox label={n.courseCode === courseCode ? n.title : `${n.title} (${n.courseCode})`} checked={chosen.includes(n.id)} onChange={(e) => toggle(n.id, e.target.checked)} />
          </li>
        ))}
      </ul>
      {courseCode && list.some((n) => n.courseCode !== courseCode) && (
        <Checkbox label="Show notes from every course" checked={all} onChange={(e) => setAll(e.target.checked)} />
      )}
    </Card>
  )
}
