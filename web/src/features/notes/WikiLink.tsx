import { useContext } from 'react'
import { Link } from 'react-router'
import { WikiLinkContext } from './wikiLinkContext'

/** Renders one `[[title]]`: a router link when a note has that title (case-insensitive), else a muted "missing" link. */
export function WikiLink({ title }: { title: string }) {
  const ctx = useContext(WikiLinkContext)
  const key = title.toLowerCase()
  const target = ctx?.notes.find((n) => n.title.trim().toLowerCase() === key)
  if (target) {
    return (
      <Link className="md-wikilink" to={`/notes/${target.id}`}>
        {title}
      </Link>
    )
  }
  return (
    <span className="md-wikilink md-wikilink--missing">
      <span>{title}</span>
      <span className="sr-only"> (note not found)</span>
      {ctx && (
        <button type="button" className="md-wikilink__create" onClick={() => ctx.onCreate(title)} aria-label={`Create note "${title}"`}>
          Create note
        </button>
      )}
    </span>
  )
}
