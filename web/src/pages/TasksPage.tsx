import { Fragment, useState } from 'react'
import { Link } from 'react-router'
import { useSemesterCourses, useTasks } from '../api/hooks'
import type { TaskItem, TaskType } from '../api/types'
import { TaskSheet } from '../components/TaskSheet'
import { byDue, doneToday, groupOpen } from '../features/tasks/groups'
import { DoneList, TaskList } from '../features/tasks/TaskList'
import { useRowActions } from '../features/tasks/useRowActions'
import { Loading } from '../nx/icons'
import { CourseMark } from '../nx/Mark'
import { SecHead } from '../nx/SecHead'
import { Segmented } from '../nx/Segmented'
import { State } from '../nx/State'
import { useNow } from '../shell/useNow'
import { useShell } from '../shell/ShellContext'
import './TasksPage.css'

type Status = 'open' | 'done' | 'all'
const TYPES: TaskType[] = ['assignment', 'exam', 'quiz', 'reading', 'project', 'other']
const capital = (s: string) => s[0].toUpperCase() + s.slice(1)

export function TasksPage() {
  const now = useNow()
  const tasks = useTasks({ status: 'all' })
  const courses = useSemesterCourses()
  const actions = useRowActions(now)
  const { openTaskSheet } = useShell()
  const [filtering, setFiltering] = useState(false)
  const [status, setStatus] = useState<Status>('open')
  const [course, setCourse] = useState('')
  const [type, setType] = useState('')

  if (tasks.isPending) return <Loading />
  if (tasks.isError) return <State kind="asleep" on={[() => void tasks.refetch()]} />

  const all: TaskItem[] = Array.isArray(tasks.data) ? tasks.data : []
  const list = Array.isArray(courses.data) ? courses.data : []
  // No task has ever been added (or every one was deleted): the whole page says so.
  if (all.length === 0) return <State kind="first" courses={list.length} on={[openTaskSheet]} />

  const shown = all.filter((t) => (!course || t.courseCode === course) && (!type || t.type === type))
  const groups = status === 'done' ? [] : groupOpen(shown, now)
  const done = status === 'open' ? doneToday(shown, now) : shown.filter((t) => t.completedAt !== null).sort(byDue)
  const narrowed = status !== 'open' || course !== '' || type !== ''
  const openCount = (code: string) => all.filter((t) => t.courseCode === code && t.completedAt === null).length

  return (
    <>
      <h1 className="sr-only">Tasks</h1>
      <div className="cols wide">
        <section>
          {groups.map((g) => (
            <Fragment key={g.name}>
              <SecHead name={g.name} note={g.tasks.length} />
              <TaskList tasks={g.tasks} now={now} actions={actions} />
            </Fragment>
          ))}
          {groups.length === 0 && status !== 'done' && <p className="mut">{narrowed ? 'No tasks match. Try a different filter.' : 'Nothing left. Suspicious.'}</p>}
          {status === 'done' && done.length === 0 && <p className="mut">No tasks match. Try a different filter.</p>}
          {done.length > 0 && (
            <>
              <SecHead name={status === 'open' ? 'done-today/' : 'done/'} note={done.length} />
              <DoneList tasks={done} actions={actions} />
            </>
          )}
        </section>
        <aside>
          <SecHead name="by-course/" note="">
            <button type="button" className="lnk tfilter" aria-expanded={filtering} onClick={() => setFiltering((v) => !v)}>
              Filter
            </button>
          </SecHead>
          <ul className="bycourse">
            {list.map((c) => (
              <li key={c.code}>
                <Link to={`/courses/${encodeURIComponent(c.code)}`}>
                  <CourseMark code={c.code} />
                  <b>{c.code}</b>
                  <span>{openCount(c.code) || 'clear'}</span>
                </Link>
              </li>
            ))}
          </ul>
          {filtering && (
            <div className="tfilters">
              <h4>Status</h4>
              <Segmented
                label="Status"
                wrap
                value={status}
                onChange={setStatus}
                options={[
                  { value: 'open', label: 'Open' },
                  { value: 'done', label: 'Done' },
                  { value: 'all', label: 'All' },
                ]}
              />
              <h4>Course</h4>
              <Segmented label="Course" wrap value={course} onChange={setCourse} options={[{ value: '', label: 'All courses' }, ...list.map((c) => ({ value: c.code, label: c.code }))]} />
              <h4>Type</h4>
              <Segmented label="Type" wrap value={type} onChange={setType} options={[{ value: '', label: 'All types' }, ...TYPES.map((t) => ({ value: t as string, label: capital(t) }))]} />
            </div>
          )}
        </aside>
      </div>
      <TaskSheet open={actions.editing !== undefined} onClose={() => actions.setEditing(undefined)} task={actions.editing} />
    </>
  )
}
