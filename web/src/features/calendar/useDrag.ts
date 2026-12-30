import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { TaskItem } from '../../api/types'
import { Sound } from '../../lib/sound'
import { GRID_START, HOUR_PX, dropStart, resizedLength } from './plan'
import type { Block } from './plan'

/** Where the dragged block would land: a day column, its start and length, and who already has that time. */
export interface Target {
  day: string
  start: number
  length: number
  clash: string | null
}

export interface Drag {
  task: TaskItem
  at: Target | null
  resizing: boolean
}

interface Options {
  clashAt: (day: string, start: number, end: number, skip: number) => string | null
  onDrop: (task: TaskItem, at: Target) => void
  onRefuse: (name: string) => void
}

/**
 * The prototype's drag: from the inbox onto a day, or moving a planned block, snapping to half hours and saying
 * so when it clashes. Pulling a block's bottom edge changes its length. Only the pointer that started it counts.
 * Escape, a lost pointer, the window losing focus or a mouse with no button held cancels.
 */
export function useDrag(options: Options) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const latest = useRef(options)
  const stop = useRef<(() => void) | null>(null)
  const pointer = useRef(0)
  useEffect(() => {
    latest.current = options
  })
  useEffect(() => () => stop.current?.(), [])

  function onPointerDown(e: ReactPointerEvent<HTMLElement>, task: TaskItem, length: number, block?: Block) {
    const target = e.target as Element
    if (e.button || target.closest('button')) return
    const id = e.pointerId
    // A second finger does not take over.
    if (stop.current && pointer.current !== id) return
    pointer.current = id
    e.preventDefault()
    const host = e.currentTarget
    const hadButtons = e.buttons > 0
    try {
      host.setPointerCapture?.(id)
    } catch {
      // Synthetic pointer events in tests are not active pointers.
    }
    const resizing = !!block && !!target.closest('.rz')
    const column = resizing ? e.currentTarget.closest<HTMLElement>('[data-slots]') : null
    const x0 = e.clientX
    const y0 = e.clientY
    let moved = false
    let at: Target | null = null

    const aim = (x: number, y: number): Target | null => {
      let day: string | undefined
      let start: number
      let len = length
      if (resizing && block && column) {
        day = block.day
        start = block.start
        len = resizedLength(start, GRID_START + ((y - column.getBoundingClientRect().top) / HOUR_PX) * 60, length)
      } else {
        const under = document.elementsFromPoint(x, y).find((n) => n.matches('.day'))
        const slots = under?.querySelector<HTMLElement>('[data-slots]')
        if (!under || !slots) return null
        day = (under as HTMLElement).dataset.d
        start = dropStart(y - slots.getBoundingClientRect().top, len)
      }
      if (!day) return null
      return { day, start, length: len, clash: latest.current.clashAt(day, start, start + len, task.id) }
    }
    const move = (v: PointerEvent) => {
      if (v.pointerId !== id) return
      // The pointer came up where the page could not hear it.
      if ((hadButtons || v.pointerType === 'mouse') && v.buttons === 0) return end(false)
      if (!moved && Math.hypot(v.clientX - x0, v.clientY - y0) < 5) return
      moved = true
      document.body.classList.add('drag')
      const next = aim(v.clientX, v.clientY)
      if (next && (at?.day !== next.day || at.start !== next.start || at.length !== next.length)) Sound.play('tick')
      at = next
      setDrag({ task, at, resizing })
    }
    const end = (drop: boolean) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('blur', abort)
      document.removeEventListener('visibilitychange', onVisibility)
      host.removeEventListener('lostpointercapture', lost)
      try {
        if (host.hasPointerCapture?.(id)) host.releasePointerCapture?.(id)
      } catch {
        // Ignore if the element already detached or capture was lost.
      }
      document.body.classList.remove('drag')
      stop.current = null
      setDrag(null)
      if (!drop || !at) return
      if (at.clash) latest.current.onRefuse(at.clash)
      else latest.current.onDrop(task, at)
    }
    const abort = () => end(false)
    const onVisibility = () => void (document.hidden && abort())
    const lost = (v: PointerEvent) => void (v.pointerId === id && end(false))
    const up = (v: PointerEvent) => void (v.pointerId === id && end(true))
    const cancel = (v: PointerEvent) => void (v.pointerId === id && end(false))
    const key = (k: KeyboardEvent) => {
      if (k.key !== 'Escape') return
      k.preventDefault()
      k.stopPropagation()
      abort()
    }

    stop.current?.()
    stop.current = abort
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key, true)
    window.addEventListener('blur', abort)
    document.addEventListener('visibilitychange', onVisibility)
    host.addEventListener('lostpointercapture', lost)
  }

  return { drag, onPointerDown }
}
