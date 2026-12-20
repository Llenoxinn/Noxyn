import { Link } from 'react-router'
import { useBacklinks } from '../../api/hooks'
import { CourseDot } from '../../components/ui'
import './notes.css'

/** "Linked from" list: notes whose body contains `[[<this note's title>]]`. */
export function BacklinksPanel({ noteId }: { noteId: number }) {
  const backlinks = useBacklinks(noteId)
  return (
    <section className="backlinks" aria-labelledby="backlinks-title">
      <h2 id="backlinks-title" className="backlinks__title">
        Linked from
      </h2>
      {backlinks.isError ? (
        <p className="note-hint">Could not load linking notes.</p>
      ) : !backlinks.data ? (
        <p className="note-hint">Loading…</p>
      ) : backlinks.data.length === 0 ? (
        <p className="note-hint">No notes link here yet. Write [[ and this note&apos;s title in another note.</p>
      ) : (
        <ul className="backlinks__list">
          {backlinks.data.map((n) => (
            <li key={n.id}>
              <Link className="backlinks__link" to={`/notes/${n.id}`}>
                <CourseDot code={n.courseCode} />
                <span className="backlinks__course">{n.courseCode}</span>
                <span>{n.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
