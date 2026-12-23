import { useSyncExternalStore } from 'react'
import { looksVersion, subscribeLooks } from '../design/courseLooks'
import { MARKS, runs } from '../design/marks'
import type { MarkId, MarkSize } from '../design/marks'
import { courseToken } from '../design/themes'

interface MarkProps {
  id: MarkId
  /** 7, 14, 21, 28, 42, 84 or 119 px only, so each pixel lands on whole screen pixels. */
  size?: MarkSize
  /** Fill. Defaults to the course colour for course marks, otherwise the text colour. */
  color?: string
}

/** A pixel mark: a course, a Dojo category or the logo, on the prototype's 7 by 7 grid (the 5 by 5 logo sits at its top left). Decorative, so screen readers skip it. */
export function Mark({ id, size = 21, color }: MarkProps) {
  useSyncExternalStore(subscribeLooks, looksVersion) // redraws when the owner changes a course's mark
  const rows = MARKS[id]
  const fill = color ?? (courseToken(id) ? `var(--${id})` : 'currentColor')
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
      {runs(rows).map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={fill} />
      ))}
    </svg>
  )
}

/** The mark of a course code ("CMSC 141"), or nothing for a code without one. */
export function CourseMark({ code, size = 21, color }: { code: string | null | undefined; size?: MarkSize; color?: string }) {
  const id = courseToken(code)
  return id ? <Mark id={id} size={size} color={color} /> : null
}
