import { useState } from 'react'
import { Link } from 'react-router'
import { useSemester, useTasks } from '../../api/hooks'
import { Loading } from '../../nx/icons'
import { SecHead } from '../../nx/SecHead'
import { State } from '../../nx/State'
import type { ShelfCourse } from '../../pages/FilesPage'
import { errorText, useSyllabus } from './api'
import type { StoredFile, Syllabus } from './api'
import { DatesDialog } from './DatesDialog'
import { alreadyAdded, dateLine } from './lib'
import { Moved } from './Moved'
import type { FileActions } from './Moved'

interface Props {
  file: StoredFile | undefined
  course: ShelfCourse
  week: { week: number; total: number } | null
  onPick: () => void
}

export function SyllabusPanel({ file, course, week, onPick, onReplace, onTakeOff }: Props & FileActions) {
  const syllabus = useSyllabus(file)

  if (!file) {
    return (
      <section>
        <State kind="shelf" small course={course.code} on={[onPick]} />
      </section>
    )
  }

  if (file.missing) {
    return (
      <section>
        <Moved small file={file} onReplace={onReplace} onTakeOff={onTakeOff} />
      </section>
    )
  }

  const to = `/files/${course.token}/${file.id}`
  const weeks = syllabus.data?.weeks ?? []
  const note = !syllabus.data ? '' : !weeks.length ? (syllabus.data.unreadWeeks.length ? '' : 'grading only') : week ? `week ${week.week} of ${week.total}` : `${weeks.length} weeks`
  return (
    <section>
      <SecHead name="syllabus/" note={note}>
        <Link className="lnk" to={to}>
          {file.kind === 'pdf' ? 'Open the PDF' : 'Open the file'}
        </Link>
      </SecHead>
      {syllabus.isPending ? (
        <Loading />
      ) : syllabus.isError ? (
        <p className="mut">{errorText(syllabus.error, 'This syllabus could not be read.')}</p>
      ) : (
        <Read syllabus={syllabus.data} course={course} current={week?.week ?? null} />
      )}
    </section>
  )
}

/** Rows the text reader returned that have no safe place, exactly as it returned them. */
function AsRead({ rows }: { rows: string[] }) {
  if (!rows.length) return null
  return (
    <div className="files-asread">
      <h4>As read from the page</h4>
      <ul className="mut">
        {rows.map((row, i) => (
          <li key={i}>{row}</li>
        ))}
      </ul>
    </div>
  )
}

function Read({ syllabus: { weeks, grade, dates, unreadWeeks, unreadGrade }, course, current }: { syllabus: Syllabus; course: ShelfCourse; current: number | null }) {
  const tasks = useTasks({ courseCode: course.code, status: 'all' })
  const semester = useSemester()
  const [checking, setChecking] = useState(false)
  const done = tasks.data ?? []
  const added = dates.length > 0 && dates.every((d) => alreadyAdded(d, done))
  const now = current !== null && current <= weeks.length ? current : null
  return (
    <>
      {weeks.length > 0 ? (
        <>
          {now && weeks[now - 1] && <h1 className="h2">{weeks[now - 1]}</h1>}
          {now && weeks[now] && <p className="mut">Next week: {weeks[now]!.toLowerCase()}.</p>}
          <ol className="weeks">
            {weeks.map((topic, i) => (
              <li key={i} className={`${now && i + 1 < now ? 'past' : i + 1 === now ? 'now' : ''} ${/midterm|exam/i.test(topic ?? '') ? 'exam' : ''}`} title={topic ? `Week ${i + 1}: ${topic}` : `Week ${i + 1}`}>
                <i />
                <b>{i + 1}</b>
              </li>
            ))}
          </ol>
          <div className="wkl">
            <details>
              <summary>All {weeks.length} weeks</summary>
              <ol>
                {weeks.map((topic, i) => (
                  <li key={i} className={i + 1 === now ? 'now' : ''}>
                    <b>{i + 1}</b>
                    {topic}
                  </li>
                ))}
              </ol>
            </details>
          </div>
          <AsRead rows={unreadWeeks} />
        </>
      ) : unreadWeeks.length > 0 ? (
        <AsRead rows={unreadWeeks} />
      ) : (
        <p className="mut">This syllabus has no week plan, so only the grading is shown.</p>
      )}
      {grade.length > 0 && (
        <>
          <h3>What counts</h3>
          <div className="grade2">
            {grade.map((part, i) => (
              <div key={i} style={{ flex: part.percent, ['--k' as string]: `${Math.max(12, 100 - i * 22)}%` }}>
                <b>{part.percent}</b>
                <small>{part.label}</small>
              </div>
            ))}
          </div>
        </>
      )}
      {grade.length === 0 && unreadGrade.length > 0 && (
        <>
          <h3>What counts</h3>
          <AsRead rows={unreadGrade} />
        </>
      )}
      {dates.length > 0 && (
        <div className="found">
          <span>
            <b>
              {dates.length} date{dates.length === 1 ? '' : 's'} found in this syllabus
            </b>
            <small>{dates.map(dateLine).join(', ')}</small>
          </span>
          {/* Without the task list, a date already added would be added twice. */}
          <button type="button" className="btn sec sm" disabled={added || !tasks.data || semester.isPending} onClick={() => setChecking(true)}>
            {added ? 'Added' : 'Add to Tasks'}
          </button>
        </div>
      )}
      {dates.length > 0 && tasks.isError && (
        <p className="files-error" role="alert">
          Your tasks did not load, so these dates cannot be added yet.
        </p>
      )}
      {checking && <DatesDialog dates={dates} tasks={done} semester={semester.data} course={course} onClose={() => setChecking(false)} />}
    </>
  )
}
