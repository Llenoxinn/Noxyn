import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import type { TaskItem } from '../../api/types'
import { yToMinutes } from '../../lib/calendar'

const DRAG_THRESHOLD_PX = 4

export interface DragState {
  task: TaskItem
  x: number
  y: number
  /** Snapped minutes under the pointer, or null when it is not over the grid. */
  minutes: number | null
}

/**
 * Native pointer-event drag from an inbox item onto a time column. No library.
 * Snaps to 15 minutes, reports a live preview, and Esc (or a cancelled pointer) aborts.
 * A press that never moves past the threshold stays a normal click.
 */
export function useInboxDrag(columnRef: RefObject<HTMLElement | null>, onDrop: (task: TaskItem, minutes: number) => void) {
  const [drag, setDrag] = useState<DragState | null>(null)
  const stop = useRef<(() => void) | null>(null)
  const swallowClick = useRef(false)
  const onDropRef = useRef(onDrop)
  useEffect(() => {
    onDropRef.current = onDrop
  })
  useEffect(() => () => stop.current?.(), [])

  const minutesAt = useCallback(
    (x: number, y: number): number | null => {
      const rect = columnRef.current?.getBoundingClientRect()
      if (!rect || rect.width === 0 || rect.height === 0) return null
      if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null
      return yToMinutes(y - rect.top, rect.height)
    },
    [columnRef],
  )

  const onPointerDown = useCallback(
    (task: TaskItem, event: ReactPointerEvent) => {
      if (event.button !== 0 || event.pointerType === 'touch') return // touch uses the Schedule sheet
      const startX = event.clientX
      const startY = event.clientY
      let active = false

      const end = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', cancel)
        window.removeEventListener('keydown', key, true)
        stop.current = null
        setDrag(null)
      }
      const move = (e: PointerEvent) => {
        if (!active && Math.hypot(e.clientX - startX, e.clientY - startY) < DRAG_THRESHOLD_PX) return
        active = true
        setDrag({ task, x: e.clientX, y: e.clientY, minutes: minutesAt(e.clientX, e.clientY) })
      }
      const up = (e: PointerEvent) => {
        if (active) {
          swallowClick.current = true
          setTimeout(() => (swallowClick.current = false), 0)
          const minutes = minutesAt(e.clientX, e.clientY)
          if (minutes != null) onDropRef.current(task, minutes)
        }
        end()
      }
      const cancel = () => end()
      const key = (e: KeyboardEvent) => {
        if (e.key !== 'Escape' || !active) return
        e.preventDefault()
        e.stopPropagation()
        swallowClick.current = true
        setTimeout(() => (swallowClick.current = false), 0)
        end()
      }

      stop.current?.()
      stop.current = end
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', cancel)
      window.addEventListener('keydown', key, true)
    },
    [minutesAt],
  )

  /** Call from onClick: true when the click is just the tail of a drag and must be ignored. */
  const consumeClick = useCallback(() => swallowClick.current, [])

  return { drag, onPointerDown, consumeClick }
}
