/** Development only (/dev/states): the prototype's #states gallery, with its sample values. */
import { Loading } from '../nx/icons'
import { State } from '../nx/State'
import type { StateProps } from '../nx/State'

const ALL: StateProps[] = [
  { kind: 404 },
  { kind: 'asleep' },
  { kind: 'crash' },
  { kind: 'clear', next: 'Lab 5', when: 'Tue 10:00' },
  { kind: 'first', courses: 7 },
  { kind: 'search', query: 'pumpng' },
  { kind: 'notes' },
  { kind: 'review', cards: 14, minutes: 9, missed: 1, tomorrow: 9 },
  { kind: 'classroom' },
  { kind: 'dojo', count: 3 },
  { kind: 'backup' },
  { kind: 'lot' },
  { kind: 'files' },
  { kind: 'shelf', course: 'PE 2' },
  { kind: 'moved', file: 'Module 8' },
  { kind: 'weekend', day: 'Sunday' },
  { kind: 'inbox' },
  { kind: 'loop' },
  { kind: 'nocode' },
  { kind: 'career' },
  { kind: 'google', time: '13:02' },
  { kind: 'save' },
]

export function StatesPage() {
  return (
    <>
      <header className="calhead">
        <h1 className="h2">Every state</h1>
        <p className="mut">What Noxyn says when there is nothing to show, or something broke.</p>
      </header>
      <div className="allstates">
        {ALL.map((props) => (
          <State key={props.kind} {...props} small />
        ))}
        <section className="state small loading">
          <small className="lab">loading</small>
          <Loading />
        </section>
      </div>
    </>
  )
}
