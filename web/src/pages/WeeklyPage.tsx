import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { useCompleteTask } from '../api/hooks'
import type { TaskItem } from '../api/types'
import { PageHeader } from '../components/PageHeader'
import { TaskSheet } from '../components/TaskSheet'
import { Button, Card, Checkbox, EmptyState, IconButton, Skeleton, useToast } from '../components/ui'
import { FocusBars } from '../features/focus/FocusBars'
import '../features/focus/focus.css'
import { formatMinutes } from '../features/focus/focusLib'
import { useWeeklyReview } from '../features/weekly/weeklyApi'
import type { WeeklyReview } from '../features/weekly/weeklyApi'
import '../features/weekly/weekly.css'
import { formatManila } from '../lib/dates'
import { roundHours } from '../lib/schedule'

/** Noon Manila on a "yyyy-MM-dd" date, so formatting and adding days never slip to another day. */
const noon = (date: string) => Date.parse(`${date}T12:00:00+08:00`)
const label = (date: string, pattern = 'MMM d') => formatManila(noon(date), pattern)
const shift = (date: string, days: number) => formatManila(noon(date) + days * 86_400_000, 'yyyy-MM-dd')
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

/** /weekly?week=2026-03-02 (any date in the week). Look back at one week and plan the next. */
export function WeeklyPage() {
  const [params, setParams] = useSearchParams()
  const week = useWeeklyReview(params.get('week') ?? undefined)
  const data = week.data
  const go = (days: number) => data && setParams({ week: shift(data.weekStart, days) }, { replace: true })

  return (
    <>
      <PageHeader
        title="Weekly review"
        subtitle={data ? `${label(data.weekStart)} to ${label(data.weekEnd, 'MMM d, yyyy')}` : undefined}
        actions={
          <>
            <IconButton label="Previous week" icon={<ChevronLeft size={18} />} disabled={!data} onClick={() => go(-7)} />
            {params.has('week') && <Button size="sm" variant="ghost" onClick={() => setParams({}, { replace: true })}>This week</Button>}
            <IconButton label="Next week" icon={<ChevronRight size={18} />} disabled={!data} onClick={() => go(7)} />
          </>
        }
      />
      {week.isPending ? (
        <Skeleton height="16rem" />
      ) : week.isError ? (
        week.error instanceof ApiError && week.error.status === 400 ? (
          <EmptyState title="That is not a week" description="The date in the link is not one Noxyn can read." action={<Link to="/weekly">Open this week</Link>} />
        ) : (
        <EmptyState title="Could not load the week" description="Check that the local API is running, then reload." />
        )
      ) : (
        <Week data={week.data} />
      )}
    </>
  )
}

function Week({ data }: { data: WeeklyReview }) {
  const complete = useCompleteTask()
  const { toast } = useToast()
  const [editing, setEditing] = useState<TaskItem | undefined>()
  const classHours = data.nextWeek.reduce((sum, d) => sum + d.classHours, 0)
  const dueCount = data.nextWeek.reduce((sum, d) => sum + d.tasks.length, 0)

  const toggle = (task: TaskItem, done: boolean) => {
    complete.mutate(
      { id: task.id, completed: done },
      { onError: () => toast({ message: 'Could not update that task', tone: 'danger' }) },
    )
  }

  const rows = (tasks: TaskItem[]) => (
    <ul className="plain weekly__tasks">
      {tasks.map((t) => (
        <li key={t.id} className="weekly__task">
          <Checkbox
            label={`Mark "${t.title}" as done`}
            checked={t.completedAt !== null}
            onChange={(e) => toggle(t, e.target.checked)}
          />
          <button type="button" className="lnk" onClick={() => setEditing(t)}>
            Edit
          </button>
        </li>
      ))}
    </ul>
  )

  return (
    <div className="weekly">
      <Card role="region" aria-labelledby="weekly-slipped" className="weekly__section">
        <h2 id="weekly-slipped">Slipped ({data.slipped.length})</h2>
        {data.slipped.length === 0 ? (
          <p className="weekly__muted">Nothing due this week was left open.</p>
        ) : (
          <>
            <p className="weekly__muted">Due this week and still open. Open one to give it a new date.</p>
            {rows(data.slipped)}
          </>
        )}
      </Card>

      <Card role="region" aria-labelledby="weekly-next" className="weekly__section">
        <h2 id="weekly-next">Coming week</h2>
        <p className="weekly__muted">{count(dueCount, 'task')} due, {roundHours(classHours)} h of classes</p>
        <ul className="weekly__days">
          {data.nextWeek.map((d) => (
            <li key={d.date} className="weekly__day">
              <strong>{label(d.date, 'EEE, MMM d')}</strong>
              <div>
                <span className="weekly__muted">{d.classHours > 0 ? `${roundHours(d.classHours)} h of classes` : 'No classes'}</span>
                {d.tasks.length > 0 && (
                  <ul>
                    {d.tasks.map((t) => <li key={t.id}>{t.title}{t.courseCode && <span className="weekly__muted"> · {t.courseCode}</span>}</li>)}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card role="region" aria-labelledby="weekly-cards" className="weekly__section">
        <h2 id="weekly-cards">Review cards</h2>
        <p className="weekly__muted">
          {count(data.cardsDue, 'card')} due now, {data.cardsDueByNextWeek} by the end of the coming week. <Link to="/review">Review</Link>
        </p>
      </Card>

      <Card role="region" aria-labelledby="weekly-study" className="weekly__section">
        <h2 id="weekly-study">Study time: {formatMinutes(data.study.totalMinutes)}</h2>
        {data.study.byCourse.length === 0 ? <p className="weekly__muted">No focus time this week.</p> : <FocusBars stats={data.study} />}
      </Card>

      <Card role="region" aria-labelledby="weekly-finished" className="weekly__section">
        <h2 id="weekly-finished">Finished ({data.finished.length})</h2>
        {data.finished.length === 0 ? <p className="weekly__muted">Nothing finished this week yet.</p> : rows(data.finished)}
      </Card>
      <TaskSheet open={editing !== undefined} onClose={() => setEditing(undefined)} task={editing} />
    </div>
  )
}
