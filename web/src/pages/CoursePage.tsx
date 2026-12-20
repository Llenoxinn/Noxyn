import { GraduationCap } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { useCourses, useNotes, useSchedule, useTasks } from '../api/hooks'
import { NextClassCard } from '../components/NextClassCard'
import { PageHeader } from '../components/PageHeader'
import { Badge, Card, CourseDot, EmptyState, Skeleton } from '../components/ui'
import { toolsForCourse } from '../data/tools'
import { formatManila } from '../lib/dates'
import './CoursePage.css'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function timeLabel(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** /courses/:code. `code` arrives decoded, e.g. "CMSC 141" for /courses/CMSC%20141. */
export function CoursePage() {
  const { code = '' } = useParams()
  const courses = useCourses()
  const tasks = useTasks({ courseCode: code, status: 'open' })
  const schedule = useSchedule()
  const notes = useNotes({ courseCode: code })

  const course = courses.data?.find((c) => c.code === code)
  const openTasks = Array.isArray(tasks.data) ? tasks.data.filter((t) => t.courseCode === code) : []
  const slots = Array.isArray(schedule.data) ? schedule.data.filter((s) => s.courseCode === code) : []
  const noteList = Array.isArray(notes.data) ? notes.data : []
  const tools = toolsForCourse(code)

  if (courses.isPending) {
    return (
      <>
        <PageHeader title={code} />
        <Skeleton width="60%" height="1.5rem" />
      </>
    )
  }

  if (courses.isError || !course) {
    return (
      <>
        <PageHeader title={code} />
        <EmptyState
          icon={<GraduationCap size={22} />}
          title={courses.isError ? 'Could not load courses' : 'Course not found'}
          description={courses.isError ? 'Check that the local API is running.' : `There is no course with the code "${code}".`}
          action={<Link to="/">Back to Today</Link>}
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={course.code}
        subtitle={course.title || undefined}
        actions={
          <span className="course-meta">
            <CourseDot code={course.code} />
            <Badge tone="accent">{course.type}</Badge>
            <Badge>{course.units} {course.units === 1 ? 'unit' : 'units'}</Badge>
            <Badge tone={course.credited ? 'success' : 'warning'}>{course.credited ? 'Credited' : 'Not credited'}</Badge>
          </span>
        }
      />

      <div className="course-next">
        <NextClassCard courseCode={course.code} />
      </div>

      <div className="course-grid">
        <Card className="course-section" aria-labelledby="course-tasks">
          <div className="course-section__head">
            <h2 id="course-tasks">Open tasks</h2>
            <Link to="/tasks">All tasks</Link>
          </div>
          {tasks.isError ? (
            <p className="course-muted" role="alert">Could not load tasks.</p>
          ) : openTasks.length === 0 ? (
            <p className="course-muted">Nothing open for this course.</p>
          ) : (
            <ul className="course-list">
              {openTasks.map((t) => (
                <li key={t.id}>
                  <span>{t.title}</span>
                  <span className="course-muted">{t.dueAt ? formatManila(t.dueAt, 'EEE, MMM d, h:mm a') : 'No date'}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="course-section" aria-labelledby="course-schedule">
          <h2 id="course-schedule">Schedule</h2>
          {slots.length === 0 ? (
            <p className="course-muted">No class times yet. Add them in Settings.</p>
          ) : (
            <ul className="course-list">
              {slots.map((s) => (
                <li key={s.id}>
                  <span>{DAYS[s.dayOfWeek]}, {timeLabel(s.startTime)} to {timeLabel(s.endTime)}</span>
                  <span className="course-muted">{[s.kind, s.room].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="course-section" aria-labelledby="course-notes">
          <div className="course-section__head">
            <h2 id="course-notes">Notes</h2>
            <Link to="/notes">All notes</Link>
          </div>
          <Link className="ui-btn ui-btn--secondary ui-btn--md course-practice" to={`/review?course=${encodeURIComponent(code)}`}>Practice</Link>
          {notes.isError ? (
            <p className="course-muted" role="alert">Could not load notes.</p>
          ) : noteList.length === 0 ? (
            <p className="course-muted">No notes for this course yet.</p>
          ) : (
            <ul className="course-list">
              {noteList.map((n, i) => (
                <li key={n.id ?? i}>
                  <Link to={`/notes/${n.id}`}>{n.title}</Link>
                  <span className="course-muted">{n.updatedAt ? formatManila(n.updatedAt, 'MMM d') : ''}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <section aria-labelledby="course-tools" className="course-section course-section--bare">
          <h2 id="course-tools">Tools</h2>
          {tools.length === 0 ? (
            <p className="course-muted">No tools for this course yet.</p>
          ) : (
            <ul className="course-tools">
              {tools.map((t) => (
                <li key={t.id}>
                  <Link className="course-tool" to={`/tools/${t.id}`}>
                    <strong>{t.name}</strong>
                    <span className="course-muted">{t.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
