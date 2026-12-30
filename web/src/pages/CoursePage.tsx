/** The prototype's V.course: one course's open tasks, notes, files and tools. */
import { useState } from 'react'
import type { CSSProperties } from 'react'
import { Link, useParams } from 'react-router'
import { useCourses, useNotes, useSchedule, useTasks } from '../api/hooks'
import type { Course } from '../api/types'
import { TaskSheet } from '../components/TaskSheet'
import { toolsForCourse } from '../data/tools'
import { courseToken } from '../design/themes'
import { AbsenceCard } from '../features/absences/AbsenceCard'
import { byWeek, classTimes, dayName, noteWhen } from '../features/courses/courseWords'
import { useNoteCards } from '../features/courses/useNoteCards'
import { useFiles } from '../features/files/api'
import { rowText } from '../features/files/lib'
import { CourseLinksCard } from '../features/links/CourseLinksCard'
import { byDue } from '../features/tasks/groups'
import { TaskList } from '../features/tasks/TaskList'
import { useRowActions } from '../features/tasks/useRowActions'
import { Loading } from '../nx/icons'
import { CourseMark } from '../nx/Mark'
import { SecHead } from '../nx/SecHead'
import { State } from '../nx/State'
import { useShell } from '../shell/ShellContext'
import { useNow } from '../shell/useNow'
import './CoursePage.css'

/** /courses/:code. `code` arrives decoded, e.g. "CMSC 141" for /courses/CMSC%20141. */
export function CoursePage() {
  const { code = '' } = useParams()
  const courses = useCourses()
  const { openSearch } = useShell()

  if (courses.isPending) return <Loading />
  if (courses.isError) return <State kind="asleep" on={[() => void courses.refetch()]} />
  const course = Array.isArray(courses.data) ? courses.data.find((c) => c.code === code) : undefined
  if (!course) return <State kind={404} on={[undefined, openSearch]} />
  return <CourseView key={course.code} course={course} />
}

function CourseView({ course }: { course: Course }) {
  const { code } = course
  const now = useNow()
  const tasks = useTasks({ courseCode: code, status: 'open' })
  const schedule = useSchedule()
  const notes = useNotes({ courseCode: code })
  const files = useFiles()
  const actions = useRowActions(now)
  const [details, setDetails] = useState(false)

  const open = (Array.isArray(tasks.data) ? tasks.data : []).filter((t) => t.courseCode === code && t.completedAt === null).sort(byDue)
  const slots = byWeek((Array.isArray(schedule.data) ? schedule.data : []).filter((s) => s.courseCode === code))
  const list = Array.isArray(notes.data) ? notes.data : []
  const courseFiles = (Array.isArray(files.data) ? files.data : []).filter((f) => f.courseCode === code)
  const shelfTo = courseToken(code) ? `/files/${courseToken(code)}` : '/files'
  const cards = useNoteCards(list)
  const tools = toolsForCourse(code)
  const id = courseToken(code) ?? 'text'
  const units = `${course.units} ${course.units === 1 ? 'unit' : 'units'}`

  const meta = (noteId: number, at: string) => {
    const n = cards.get(noteId)
    return [n === undefined ? null : `${n} card${n === 1 ? '' : 's'}`, noteWhen(at, now)].filter(Boolean).join(', ')
  }

  return (
    <div className="course" style={{ '--c': `var(--${id})`, '--onc': `var(--on-${id})` } as CSSProperties}>
      <header>
        <i>
          <CourseMark code={code} size={84} />
        </i>
        <div>
          <p className="path">{code.toLowerCase().replace(' ', '-')}/</p>
          <h1>{course.title || code}</h1>
          <p>
            {classTimes(slots)}{' '}
            <button type="button" className="lnk" aria-expanded={details} onClick={() => setDetails((v) => !v)}>
              Details
            </button>
          </p>
          {details && (
            <ul className="cmore">
              <li>
                {course.type}, {units}, {course.credited ? 'credited' : 'not credited'}.
              </li>
              {slots.map((s) => (
                <li key={s.id}>{[`${dayName(s.dayOfWeek)} ${s.startTime} to ${s.endTime}`, s.kind, s.room].filter(Boolean).join(', ')}</li>
              ))}
              {schedule.isSuccess && slots.length === 0 && <li>No class times yet. Add them in Settings.</li>}
            </ul>
          )}
        </div>
      </header>
      <div className="cols four">
        <section>
          <SecHead name="open/" note={tasks.isSuccess ? open.length : ''} />
          {tasks.isError ? (
            <p className="mut" role="alert">
              Could not load tasks.
            </p>
          ) : open.length > 0 ? (
            <TaskList tasks={open} now={now} actions={actions} />
          ) : (
            tasks.isSuccess && <p className="mut">Nothing open here.</p>
          )}
        </section>
        <section>
          <SecHead name="notes/" note={notes.isSuccess ? list.length : ''}>
            {list.length > 0 && (
              <Link className="lnk" to={`/review?course=${encodeURIComponent(code)}`}>
                Practice
              </Link>
            )}
          </SecHead>
          <ul className="plain">
            {list.map((n) => (
              <li key={n.id}>
                <Link to={`/notes/${n.id}`}>
                  <b>{n.title}</b>
                  <small>{meta(n.id, n.updatedAt)}</small>
                </Link>
              </li>
            ))}
            {notes.isSuccess && list.length === 0 && <p className="mut">No notes yet. Write the one thing you would forget first.</p>}
            {notes.isError && (
              <p className="mut" role="alert">
                Could not load notes.
              </p>
            )}
          </ul>
        </section>
        <section>
          <SecHead name="files/" note={files.isSuccess ? courseFiles.length : ''}>
            <Link className="lnk" to={shelfTo}>
              Shelf
            </Link>
          </SecHead>
          <ul className="plain">
            {courseFiles.map((f) => (
              <li key={f.id}>
                <Link to={`${shelfTo}/${f.id}`}>
                  <b>{f.name}</b>
                  <small>{rowText(f).small}</small>
                </Link>
              </li>
            ))}
            {files.isSuccess && courseFiles.length === 0 && (
              <li>
                <Link to={shelfTo}>
                  <b>Open the files shelf</b>
                  <small>Drop a syllabus or module there.</small>
                </Link>
              </li>
            )}
            {files.isError && (
              <p className="mut" role="alert">
                Could not load files.
              </p>
            )}
          </ul>
        </section>
        <section>
          <SecHead name="tools/" note="" />
          <ul className="plain">
            {tools.map((t) => (
              <li key={t.id}>
                <Link to={`/tools/${t.id}`}>
                  <b>{t.name}</b>
                </Link>
              </li>
            ))}
            {tools.length === 0 && <p className="mut">No tools for this one.</p>}
          </ul>
        </section>
      </div>
      {/* Dojo has no classes to miss, so its links take the whole row. */}
      <div className={course.type === 'Practice' ? 'cols lone' : 'cols'}>
        <CourseLinksCard courseCode={code} />
        {course.type !== 'Practice' && <AbsenceCard courseCode={code} />}
      </div>
      <TaskSheet open={actions.editing !== undefined} onClose={() => actions.setEditing(undefined)} task={actions.editing} />
    </div>
  )
}
