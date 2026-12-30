import { useEffect, useRef, useState } from 'react'
import { useSemesterCourses, useUpdateCourse } from '../../api/hooks'
import type { Course } from '../../api/types'
import { useToast } from '../../components/ui'
import { COLOUR_NAMES, DEFAULT_MARKS, MARK_NAMES, PICKS, TINTS, themed } from '../../design/courseLooks'
import { runs } from '../../design/marks'
import type { MarkId, MarkSize } from '../../design/marks'
import { courseToken, inkOn, isDarkName, palette } from '../../design/themes'
import type { CourseId } from '../../design/themes'
import { Sound } from '../../lib/sound'
import { resolveTheme, useTheme } from '../../lib/theme'
import { Button } from '../../nx/Button'
import { Field } from '../../nx/Field'
import { Mark } from '../../nx/Mark'

/** A mark as it shipped: in the picker "CMSC 141" stays its own drawing even when the course has another. */
function Drawing({ id, size }: { id: MarkId; size: MarkSize }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
      {runs(DEFAULT_MARKS[id]).map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill="currentColor" />
      ))}
    </svg>
  )
}

/** Codes and titles are fixed (P8); only the mark and the colour can be changed. */
function CourseEditor({ course, id, onClose }: { course: Course; id: CourseId; onClose: () => void }) {
  const update = useUpdateCourse()
  const { toast } = useToast()
  const theme = resolveTheme(useTheme().theme)
  const dark = isDarkName(theme)
  const [mark, setMark] = useState<MarkId>((course.mark as MarkId | null | undefined) ?? id)
  // Null until a swatch is picked: then the colour the course has now stays.
  const [picked, setPicked] = useState<string | null>(null)
  const current = course.color ? themed(course.color, theme) : palette(theme)[id]
  const tint = picked ? themed(picked, theme) : current

  function save() {
    // The light version is what is saved; each theme draws its own. The course's own colour is saved as none.
    const chosen = picked === null ? (course.color ?? null) : picked === TINTS.find(([name]) => name === id)![1] ? null : picked
    update.mutate(
      { code: course.code, look: { mark: mark === id ? null : mark, color: chosen } },
      {
        onSuccess: () => {
          Sound.play('done')
          toast({ message: `${course.code} saved`, sub: 'New look everywhere, posters too.', mark: <Mark id={id} size={21} /> })
          onClose()
        },
        onError: () => toast({ message: `Could not save ${course.code}. Is the API running?`, tone: 'danger' }),
      },
    )
  }

  return (
    <div className="cedit" style={{ ['--c' as string]: tint, ['--onc' as string]: inkOn(tint) }}>
      <div className="cprev">
        <i>
          <Drawing id={mark} size={84} />
        </i>
        <p>
          <b>{course.code}</b>
          <small>{course.title}</small>
        </p>
      </div>
      <div className="cform">
        <div className="vars two">
          <Field label="Code" value={course.code} readOnly />
          <Field label="Name" value={course.title} readOnly />
        </div>
        <p className="fl">
          <b>Mark</b>
          <small>{`${PICKS.length} to choose from`}</small>
        </p>
        <div className="mpick" role="group" aria-label="Mark">
          {PICKS.map((m) => (
            <button key={m} type="button" aria-pressed={mark === m} aria-label={MARK_NAMES[m]} onClick={() => { setMark(m); Sound.play('tap') }}>
              <Drawing id={m} size={21} />
            </button>
          ))}
        </div>
        <p className="fl">
          <b>Colour</b>
          <small>each one has a light and a dark version</small>
        </p>
        <div className="tpick" role="group" aria-label="Colour">
          {TINTS.map(([name, light, darkTint]) => {
            const shown = themed(dark ? darkTint : light, theme)
            return (
              <button key={name} type="button" aria-pressed={tint === shown} aria-label={COLOUR_NAMES[name]} style={{ background: shown }} onClick={() => { setPicked(light); Sound.play('tap') }} />
            )
          })}
        </div>
        <div className="acts">
          <Button variant="pri" disabled={update.isPending} onClick={save}>Save course</Button>
          <Button variant="sec" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </div>
  )
}

export function CoursesSection() {
  const courses = useSemesterCourses()
  const [editing, setEditing] = useState<string | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const closed = useRef<string | null>(null)

  // Save and Cancel take their buttons away: give the keyboard back to the row's own button.
  useEffect(() => {
    if (editing === null && closed.current) list.current?.querySelector<HTMLElement>(`[data-code="${closed.current}"]`)?.focus()
    closed.current = editing
  }, [editing])

  if (courses.isError) return <p role="alert">Could not load the courses. Is the API running?</p>
  if (!Array.isArray(courses.data)) return null

  return (
    <ul className="clist" ref={list}>
      {courses.data.map((course) => {
        const id = courseToken(course.code)
        const open = editing === course.code
        return (
          <li key={course.code} className={open ? 'open' : ''}>
            <div className="crow">
              {id && <Mark id={id} size={28} />}
              <span>
                <b>{course.code}</b>
                <small>{course.title}</small>
              </span>
              {id && (
                <button
                  type="button"
                  className="lnk"
                  data-code={course.code}
                  aria-expanded={open}
                  aria-label={`${open ? 'Close' : 'Edit'} ${course.code}`}
                  onClick={() => { setEditing(open ? null : course.code); Sound.play('flip') }}
                >
                  {open ? 'Close' : 'Edit'}
                </button>
              )}
            </div>
            {open && id && <CourseEditor course={course} id={id} onClose={() => setEditing(null)} />}
          </li>
        )
      })}
    </ul>
  )
}
