/** Small pieces the calendar's views share. */
import { courseToken } from '../../design/themes'
import type { MarkSize } from '../../design/marks'
import { Mark } from '../../nx/Mark'

/** A course's mark, or the logo for a task with no course. `color` overrides the course colour. */
export function AnyMark({ code, size = 14, color }: { code: string | null; size?: MarkSize; color?: string }) {
  return <Mark id={courseToken(code) ?? 'logo'} size={size} color={color} />
}

/** The prototype's lucide() icons used here. */
function Icon({ size = 18, d }: { size?: number; d: string }) {
  return (
    <svg className="lu" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

export const PrevIcon = () => <Icon d="m15 18-6-6 6-6" />
export const NextIcon = () => <Icon d="m9 18 6-6-6-6" />
export const CloseIcon = () => <Icon size={14} d="M18 6 6 18M6 6l12 12" />

export function ShareIcon() {
  return (
    <svg className="lu" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2v13" />
      <path d="m16 6-4-4-4 4" />
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
    </svg>
  )
}
