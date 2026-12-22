import { useClassSchedule, useSemester } from '../api/hooks'
import { FootIcon, PixelSvg } from '../nx/icons'
import { Mark } from '../nx/Mark'
import { useNow } from './useNow'
import { walkState } from './walk'

const DOOR = {
  shut: ['.#######.', '.#.....#.', '.#.....#.', '.#.....#.', '.#...#.#.', '.#.....#.', '.#.....#.', '.#.....#.', '#########'],
  open: ['.#######.', '.#...###.', '.#...####', '.#...####', '.#...#.##', '.#...####', '.#...####', '.#...###.', '#########'],
}

export function WalkBand() {
  const semester = useSemester()
  const schedule = useClassSchedule()
  const now = useNow()
  const walk = walkState(Array.isArray(schedule.data) ? schedule.data : [], semester.data, now)

  // role=timer: a countdown that screen readers read when asked, not every minute.
  // Nothing known yet (loading, API down) or no class left: the empty band keeps the page from jumping.
  if (!walk) return <div id="walk" className="walk" role="timer" />

  return (
    <div id="walk" className={`walk ${walk.state}`} role="timer" aria-label={`${walk.big} until ${walk.name}, ${walk.sub}`}>
      <b className="walk-big">{walk.big}</b>
      <span className="walk-path" aria-hidden="true">
        {Array.from({ length: walk.n }, (_, i) => (
          <i key={i} className={i < walk.at ? 'gone' : i === walk.at ? 'here' : ''}>
            {i === walk.at ? (
              <span className="walker" style={{ color: 'var(--pop)' }}>
                <Mark id={walk.id} size={28} color="currentColor" />
              </span>
            ) : (
              <FootIcon />
            )}
          </i>
        ))}
      </span>
      <span className="door">
        <PixelSvg rows={DOOR[walk.door]} />
      </span>
      <span className="walk-name">
        <b>{walk.name}</b>
        <small>{walk.sub}</small>
      </span>
    </div>
  )
}
