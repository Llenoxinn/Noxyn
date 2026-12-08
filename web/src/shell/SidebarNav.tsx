import { NavLink } from 'react-router'
import { Plus, Settings } from 'lucide-react'
import { useCourses } from '../api/hooks'
import { Button, CourseDot } from '../components/ui'
import { NAV_ITEMS } from './nav'

/** Navigation list, shared by the desktop sidebar and the mobile "More" sheet. */
export function SidebarNav({ onNavigate, onNewTask }: { onNavigate?: () => void; onNewTask: () => void }) {
  const courses = useCourses()
  const linkClass = ({ isActive }: { isActive: boolean }) => (isActive ? 'nav-link is-active' : 'nav-link')

  return (
    <div className="sidenav">
      <Button variant="primary" icon={<Plus size={16} />} onClick={onNewTask} className="sidenav__new">
        New task <kbd aria-hidden="true">N</kbd>
      </Button>

      <nav aria-label="Main">
        <ul role="list" className="nav-list">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink to={to} end={end} className={linkClass} onClick={onNavigate}>
                <Icon size={18} aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <nav aria-label="Courses">
        <h2 className="nav-heading">Courses</h2>
        {courses.isPending && <p className="nav-note">Loading courses…</p>}
        {courses.isError && (
          <p role="alert" className="nav-note nav-note--error">
            Could not load courses. Is the API running on port 5180?
          </p>
        )}
        {courses.data && (
          <ul role="list" className="nav-list">
            {courses.data.map((course) => (
              <li key={course.code}>
                <NavLink
                  to={`/courses/${encodeURIComponent(course.code)}`}
                  className={linkClass}
                  onClick={onNavigate}
                  title={course.title || undefined}
                >
                  <CourseDot code={course.code} />
                  <span className="nav-link__code">{course.code}</span>
                  {!course.credited && <span className="nav-link__units">({course.units})</span>}
                  {course.title && <span className="nav-link__title">{course.title}</span>}
                </NavLink>
              </li>
            ))}
          </ul>
        )}
      </nav>

      <nav aria-label="Settings" className="sidenav__foot">
        <NavLink to="/settings" className={linkClass} onClick={onNavigate}>
          <Settings size={18} aria-hidden="true" />
          Settings
        </NavLink>
      </nav>
    </div>
  )
}
