import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Plus, Sun } from 'lucide-react'
import { useSemesterCourses, useNotes, useTasks } from '../api/hooks'
import type { TaskItem } from '../api/types'
import { NextClassCard } from '../components/NextClassCard'
import { DojoTodayCard } from '../features/dojo/DojoTodayCard'
import { FocusWeekCard } from '../features/focus/FocusWeekCard'
import { PageHeader } from '../components/PageHeader'
import { TaskSheet } from '../components/TaskSheet'
import { Button, Card, CourseDot, EmptyState, Spinner } from '../components/ui'
import { ReviewDueCard } from '../features/review/ReviewDueCard'
import { endOfManilaDay, groupToday } from '../features/tasks/due'
import { OverdueTriageBar } from '../features/tasks/OverdueTriageBar'
import { TaskSection } from '../features/tasks/TaskSection'
import { useTaskActions } from '../features/tasks/useTaskActions'
import { formatManilaLong } from '../lib/dates'
import { useShell } from '../shell/ShellContext'
import '../features/tasks/tasks.css'
import './TodayPage.css'

export function TodayPage() {
  const tasks = useTasks({ status: 'open' })
  const courses = useSemesterCourses()
  const notes = useNotes()
  const { openTaskSheet } = useShell()
  const actions = useTaskActions()
  const [editing, setEditing] = useState<TaskItem | undefined>()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])

  const open = useMemo(() => (tasks.data ?? []).filter((t) => t.completedAt === null), [tasks.data])
  const groups = useMemo(() => groupToday(open, now), [open, now])
  const perCourse = useMemo(() => {
    const counts = new Map<string, number>()
    for (const t of open) if (t.courseCode) counts.set(t.courseCode, (counts.get(t.courseCode) ?? 0) + 1)
    return counts
  }, [open])

  const common = { now, onToggle: actions.setDone, onEdit: setEditing }

  return (
    <>
      <PageHeader
        title="Today"
        subtitle={formatManilaLong(now)}
        actions={<Button variant="primary" icon={<Plus size={16} />} onClick={openTaskSheet}>New task</Button>}
      />
      <NextClassCard now={now} />
      <ReviewDueCard />
      <FocusWeekCard />
      <DojoTodayCard showPageLink />

      {tasks.isPending ? (
        <div className="today-loading"><Spinner label="Loading tasks" /></div>
      ) : tasks.isError ? (
        <EmptyState title="Could not load tasks" description="Check that the local API is running, then reload." />
      ) : open.length === 0 ? (
        <EmptyState
          icon={<Sun size={22} />}
          title="Nothing on your plate"
          description="No open tasks. Add one and it will show up here."
          action={<Button variant="primary" onClick={openTaskSheet}>New task</Button>}
        />
      ) : (
        <>
          {groups.overdue.length > 0 && (
            <TaskSection
              title="Overdue"
              tasks={groups.overdue}
              empty=""
              {...common}
              above={<OverdueTriageBar tasks={groups.overdue} now={now} onReschedule={actions.reschedule} />}
              rowActions={(t) => (
                <>
                  <Button size="sm" variant="ghost" aria-label={`Done: ${t.title}`} onClick={() => actions.setDone(t, true)}>Done</Button>
                  <Button size="sm" variant="ghost" aria-label={`Move to tomorrow: ${t.title}`} onClick={() => actions.reschedule([t], endOfManilaDay(now, 1), 'tomorrow')}>Tomorrow</Button>
                  <Button size="sm" variant="ghost" aria-label={`Drop: ${t.title}`} onClick={() => actions.drop(t)}>Drop</Button>
                </>
              )}
            />
          )}
          <TaskSection title="Due today" tasks={groups.today} empty="Nothing else due today." {...common} />
          <TaskSection title="This evening" tasks={groups.evening} empty="Nothing due after 6 PM." {...common} />
          <TaskSection title="Next 7 days" tasks={groups.week} empty="Nothing due in the next 7 days." {...common} />
          <TaskSection title="Unscheduled" tasks={groups.none} empty="Every open task has a date." {...common} />
        </>
      )}

      <section className="task-section" aria-label="Open tasks per course">
        <div className="task-section__head"><h2>By course</h2></div>
        {perCourse.size === 0 ? (
          <p className="task-section__empty">No open tasks in any course.</p>
        ) : (
          <ul className="today-courses">
            {(courses.data ?? [])
              .filter((c) => perCourse.has(c.code))
              .map((c) => (
                <li key={c.code}>
                  <Link to={`/courses/${encodeURIComponent(c.code)}`} className="today-courses__item">
                    <CourseDot code={c.code} /> <span>{c.code}</span>
                    <span className="today-courses__n">{perCourse.get(c.code)} open</span>
                  </Link>
                </li>
              ))}
          </ul>
        )}
      </section>

      <section className="task-section" aria-label="Recent notes">
        <div className="task-section__head"><h2>Recent notes</h2></div>
        {(notes.data ?? []).length === 0 ? (
          <p className="task-section__empty">No notes yet. <Link to="/notes">Open Notes</Link> to start one.</p>
        ) : (
          <Card padded={false}>
            <ul className="today-notes">
              {(notes.data ?? []).slice(0, 3).map((n) => (
                <li key={n.id}>
                  <Link to={`/notes/${n.id}`} className="today-notes__item">
                    <span className="today-notes__title"><CourseDot code={n.courseCode} /> {n.title}</span>
                    {n.excerpt && <span className="today-notes__excerpt">{n.excerpt}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      <TaskSheet open={editing !== undefined} onClose={() => setEditing(undefined)} task={editing} />
    </>
  )
}
