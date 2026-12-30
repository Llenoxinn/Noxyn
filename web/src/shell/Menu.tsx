import { Link } from 'react-router'
import type { ReactNode } from 'react'
import { useSemester } from '../api/hooks'
import { APPS } from '../data/apps'
import { COURSE_IDS, THEME_NAMES, palette } from '../design/themes'
import { Mark } from '../nx/Mark'
import { useNow } from './useNow'
import { SEMESTER_NAME, semesterWeek } from './walk'

const CODES: Record<(typeof COURSE_IDS)[number], string> = { arts1: 'ARTS 1', math10: 'MATH 10', cmsc106: 'CMSC 106', cmsc127: 'CMSC 127', cmsc133: 'CMSC 133', cmsc141: 'CMSC 141', pe2: 'PE 2' }
const HEIGHTS = [100, 92, 97, 100, 90, 98, 88]

/** The seven binders of the prototype's file shelf, still empty: the app has no files yet. */
function Shelf() {
  return (
    <div className="shelf tiny">
      {COURSE_IDS.map((c, i) => (
        <button key={c} type="button" tabIndex={-1} className="binder" style={{ ['--c' as string]: `var(--${c})`, ['--onc' as string]: `var(--on-${c})`, ['--h' as string]: `${HEIGHTS[i]}%`, ['--w' as string]: '46px' }}>
          <i>
            <Mark id={c} size={21} color="currentColor" />
          </i>
          <b>
            <span>{CODES[c]}</span>
          </b>
          <small />
        </button>
      ))}
    </div>
  )
}

const ITEMS: { to: string; title: string; text: string; visual: () => ReactNode }[] = [
  // The poster's week picture arrives with the poster page.
  { to: '/poster', title: 'Make a poster', text: 'Show off a week, a belt or the whole semester.', visual: () => null },
  { to: '/files', title: 'Files', text: 'Every syllabus and module, off the portal.', visual: () => <Shelf /> },
  {
    to: '/settings',
    title: 'Settings',
    text: 'Theme, sounds, semester, backup.',
    visual: () => (
      <div className="mt">
        {THEME_NAMES.map((t) => (
          <i key={t} style={{ background: palette(t).bg }}>
            <u style={{ background: palette(t).accent }} />
          </i>
        ))}
      </div>
    ),
  },
  {
    to: '/apps',
    title: 'Apps',
    text: 'Your other projects.',
    visual: () => (
      <div className="mapps">
        {APPS.map((a) => (
          <span key={a.id}>{a.name}</span>
        ))}
      </div>
    ),
  },
]

/** The drawer under the bar. */
export function Menu() {
  const semester = useSemester()
  const week = semesterWeek(semester.data, useNow())
  return (
    <>
      <div className="mgrid">
        {ITEMS.map((item) => (
          <Link key={item.to} to={item.to}>
            <span className="mv" aria-hidden="true">
              {item.visual()}
            </span>
            <b>{item.title}</b>
            <small>{item.text}</small>
          </Link>
        ))}
      </div>
      <footer className="mfoot">
        {import.meta.env.DEV && <Link to="/dev/system">Design system</Link>}
        <span />
        {week && <small>{`${semester.data?.name || SEMESTER_NAME}, week ${week.week} of ${week.total}`}</small>}
      </footer>
    </>
  )
}
