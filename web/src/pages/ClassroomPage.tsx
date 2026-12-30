/**
 * The prototype's V.classroom. Google Classroom is not connected, so the page shows that state. "Connect Classroom"
 * says it is not built yet and opens the API's sample data (?sample), labelled as sample.
 */
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useClassroomAnnouncements, useClassroomCoursework, useCreateTask } from '../api/hooks'
import type { ClassroomItem } from '../api/types'
import { useToast } from '../components/ui'
import { formatManila } from '../lib/dates'
import { Sound } from '../lib/sound'
import { daysFrom } from '../lib/tags'
import { Loading } from '../nx/icons'
import { CourseMark } from '../nx/Mark'
import { SecHead } from '../nx/SecHead'
import { State } from '../nx/State'
import { useNow } from '../shell/useNow'
import './ClassroomPage.css'

/** When a piece of work matters: due, or handed in today at an hour. */
function when(item: ClassroomItem, now: Date) {
  if (!item.dueAt) return 'no date'
  return daysFrom(item.dueAt, now) === 0 ? `today, ${formatManila(item.dueAt, 'HH:mm')}` : formatManila(item.dueAt, 'EEE d MMM')
}

function posted(at: string, now: Date) {
  const days = daysFrom(at, now)
  if (days === 0) return Number(formatManila(at, 'H')) < 12 ? 'this morning' : 'today'
  return days === -1 ? 'yesterday' : formatManila(at, 'EEE d MMM')
}

export function ClassroomPage() {
  const [params, setParams] = useSearchParams()
  const { toast } = useToast()

  if (params.has('sample')) return <Sample onDisconnect={() => setParams({})} />
  return (
    <>
      <h1 className="sr-only">Classroom</h1>
      <State
        kind="classroom"
        on={[
          () => {
            toast({ message: 'Classroom is not built yet', sub: 'Showing sample data. Nothing leaves this computer.' })
            setParams({ sample: '' })
          },
        ]}
      />
    </>
  )
}

function Sample({ onDisconnect }: { onDisconnect: () => void }) {
  const now = useNow()
  const coursework = useClassroomCoursework()
  const announcements = useClassroomAnnouncements()
  const create = useCreateTask()
  const { toast } = useToast()
  const [added, setAdded] = useState<string[]>([])

  if (coursework.isPending || announcements.isPending) return <Loading />
  if (coursework.isError || announcements.isError) {
    return <State kind="asleep" on={[() => void Promise.all([coursework.refetch(), announcements.refetch()])]} />
  }
  const work = Array.isArray(coursework.data) ? coursework.data : []
  const news = Array.isArray(announcements.data) ? announcements.data : []

  function add(item: ClassroomItem) {
    create.mutate(
      { title: item.title, courseCode: item.courseCode, dueAt: item.dueAt, type: 'assignment', priority: 'normal' },
      {
        onSuccess: () => {
          setAdded((ids) => [...ids, item.id])
          Sound.play('done')
          // The button is disabled now: keep the keyboard on the page.
          document.querySelector<HTMLElement>('#main')?.focus({ preventScroll: true })
        },
        onError: () => toast({ message: 'That did not save', tone: 'danger' }),
      },
    )
  }

  return (
    <>
      <h1 className="sr-only">Classroom</h1>
      <div className="cols wide">
        <section>
          <SecHead name="classroom/" note="sample data, read-only">
            <button type="button" className="lnk" onClick={onDisconnect}>
              Disconnect
            </button>
          </SecHead>
          <ul className="tasks">
            {work.map((item) => (
              <li key={item.id} className="task">
                <span className="mk">
                  <CourseMark code={item.courseCode} />
                </span>
                <div>
                  <b>{item.title}</b>
                  <small>
                    {item.courseCode}, {when(item, now)}
                  </small>
                </div>
                {item.state === 'assigned' ? (
                  <button
                    type="button"
                    className="btn sec sm"
                    disabled={added.includes(item.id) || create.isPending}
                    aria-label={added.includes(item.id) ? `Added "${item.title}"` : `Add "${item.title}" as task`}
                    onClick={() => add(item)}
                  >
                    {added.includes(item.id) ? 'Added' : 'Add as task'}
                  </button>
                ) : (
                  <span className="t-done">{item.state === 'turned_in' ? 'turned in' : 'returned'}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
        <aside>
          <SecHead name="announcements/" note={news.length} />
          {news.map((a) => (
            <div key={a.id} className="news">
              <p>
                <b>{a.courseCode}</b>
                <br />
                {a.text}
              </p>
              <small className="mut">{posted(a.postedAt, now)}</small>
            </div>
          ))}
        </aside>
      </div>
    </>
  )
}
