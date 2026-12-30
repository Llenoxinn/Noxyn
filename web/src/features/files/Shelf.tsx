import { useNavigate } from 'react-router'
import { COURSE_IDS } from '../../design/themes'
import { Sound } from '../../lib/sound'
import { Mark } from '../../nx/Mark'
import type { ShelfCourse } from '../../pages/FilesPage'
import type { StoredFile } from './api'

const HEIGHTS = [100, 92, 97, 100, 90, 98, 88]
/** A binder stops getting thicker here, so a full one cannot push the others off the shelf. */
const THICKEST = 12

export function Shelf({ courses, files, current, onPick }: { courses: ShelfCourse[]; files: StoredFile[]; current: string; onPick: () => void }) {
  const navigate = useNavigate()
  return (
    <section className="shelfw">
      <div className="shelf">
        {courses.map((c) => {
          const n = files.filter((f) => f.courseCode === c.code && !f.isSyllabus).length
          return (
            <button
              key={c.code}
              type="button"
              className={c.token === current ? 'binder on' : 'binder'}
              aria-pressed={c.token === current}
              style={{ ['--c' as string]: `var(--${c.token})`, ['--onc' as string]: `var(--on-${c.token})`, ['--h' as string]: `${HEIGHTS[COURSE_IDS.indexOf(c.token)] ?? 95}%`, ['--w' as string]: `${46 + Math.min(n, THICKEST) * 7}px` }}
              onClick={() => {
                Sound.play('flip')
                void navigate(`/files/${c.token}`)
              }}
            >
              <i>
                <Mark id={c.token} size={21} color="currentColor" />
              </i>
              <b>
                <span>{c.code}</span>
              </b>
              <small>{n || ''}</small>
            </button>
          )
        })}
        <button type="button" className="drop" onClick={onPick}>
          <b>Drop files here</b>
          <small>PDF, slides, docs. They stay on this computer.</small>
        </button>
      </div>
    </section>
  )
}
