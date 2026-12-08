import { useEffect, useState } from 'react'
import { fetchCourses, type Course } from '../api/courses'

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; courses: Course[] }

export default function CourseSidebar() {
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    fetchCourses()
      .then((courses) => {
        if (!cancelled) setState({ status: 'ready', courses })
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <nav className="sidebar" aria-label="Courses">
      <h2>Courses</h2>
      {state.status === 'loading' && <p>Loading courses…</p>}
      {state.status === 'error' && (
        <p role="alert" className="error">
          Could not load courses. Is the API running on port 5180?
        </p>
      )}
      {state.status === 'ready' && (
        <ul>
          {state.courses.map((course) => (
            <li key={course.code}>
              <span className="code">{course.code}</span>
              {course.credited ? null : <span className="units"> ({course.units})</span>}
              {course.title && <span className="title">{course.title}</span>}
            </li>
          ))}
        </ul>
      )}
    </nav>
  )
}
