import { tagOf } from '../lib/tags'
import type { TagWordData } from '../lib/tags'
import { GlassIcon, NotchIcon } from './icons'

/** One tag as the prototype draws it. */
export function TagWord({ kind, text }: TagWordData) {
  if (kind === 'late') {
    return (
      <span className="t-late">
        <b>{text}</b>
        <NotchIcon />
      </span>
    )
  }
  return (
    <span className={`t-${kind}`}>
      {kind === 'soon' && <GlassIcon />}
      {text}
    </span>
  )
}

/** The tag of a task, told the time so it can be tested. Nothing for a task without a date. */
export function Tag({ task, now }: { task: { dueAt: string | null; completedAt: string | null }; now: Date }) {
  const tag = tagOf(task, now)
  return tag && <TagWord {...tag} />
}
