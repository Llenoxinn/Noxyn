/** The shell's small drawings, copied from the prototype (viz.js, ui.js, places.js, app.js). All decorative. */
import { Fragment } from 'react'
import type { ReactNode } from 'react'
import { MARKS, runs } from '../design/marks'

export function PixelSvg({ rows }: { rows: readonly string[] }) {
  return (
    <svg className="" viewBox={`0 0 ${rows[0].length} ${rows.length}`} aria-hidden="true" shapeRendering="crispEdges">
      {runs(rows).map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill="currentColor" />
      ))}
    </svg>
  )
}

export function FootIcon() {
  return (
    <svg viewBox="0 0 14 7">
      <path d="M0 2 2 0h2v7H2L0 5zM5.3 1 12 0l2 2v3l-2 2-6.7-1z" />
    </svg>
  )
}

export type TabId = 'today' | 'tasks' | 'calendar' | 'study' | 'dojo'

// Phone tabs only. Outline when resting, solid with a cut-out when you are there. The calendar shows the real date.
const TABI: Record<TabId, (day: number) => [ReactNode, ReactNode]> = {
  today: () => [
    <Fragment key="a-1">
      <path d="M6.2 16.2a5.8 5.8 0 0 1 11.6 0z" />
      <path d="M2.5 20.2h19M12 3.6v2.9M4.3 7.2l2 2M19.7 7.2l-2 2" />
    </Fragment>,
    <path key="2" d="M10 13.4v.9M14 13.4v.9" />,
  ],
  tasks: () => [
    <path key="3" d="M19.6 12.4v5a3 3 0 0 1-3 3H6.4a3 3 0 0 1-3-3V7.2a3 3 0 0 1 3-3h7.4" />,
    <Fragment key="z-4">
      <path className="h" d="m8 11 3.600 3.800L21.200 4.200" />
      <path className="t" d="m8 11 3.600 3.800L21.200 4.200" />
    </Fragment>,
  ],
  calendar: (day) => [
    <Fragment key="a-5">
      <path d="M3.4 8a3 3 0 0 1 3-3h11.2a3 3 0 0 1 3 3v9.4a3 3 0 0 1-3 3H6.4a3 3 0 0 1-3-3z" />
      <path d="M8 2.8v4M16 2.8v4" />
    </Fragment>,
    <text key="6" x="12" y="17.4" textAnchor="middle">
      {day}
    </text>,
  ],
  study: () => [
    <path key="7" d="M12 6.6C9.8 4.9 6.700 4.300 2.800 4.500v13.300c3.900-.2 7 .5 9.200 2.200 2.200-1.700 5.300-2.400 9.200-2.200V4.500c-3.900-.2-7 .4-9.200 2.100z" />,
    <path key="8" d="M12 6.8v12.600M16 8.700v5l1.600-1.300 1.600 1.200V8.400" />,
  ],
  dojo: () => [
    <Fragment key="a-9">
      <path d="M2.400 4.200c3 1.300 6.200 1.800 9.600 1.800s6.600-.5 9.600-1.800l-.6 4.300H3z" />
      <path d="M6.600 8.500v12M17.400 8.500v12M4.600 13h14.800" />
    </Fragment>,
    null,
  ],
}

export function TabIcon({ id, on, day }: { id: TabId; on: boolean; day: number }) {
  const [a, z] = TABI[id](day)
  return (
    <svg className={`tabi ${on ? 'on' : ''}`} viewBox="0 0 24 24" aria-hidden="true">
      <g className="a">{a}</g>
      <g className="z">{z}</g>
    </svg>
  )
}

/** A speaker whose bars stand up when sound is on and lie flat when it is off. */
export function SoundIcon({ on }: { on: boolean }) {
  const bars = [[14, 6], [18, 12], [22, 17]]
  return (
    <svg className={`sndi ${on ? 'on' : ''}`} viewBox="0 0 26 20" width="26" height="20" aria-hidden="true">
      <path d="M1 7.200h3.400L9.600 2.600c.6-.5 1.400-.1 1.400.7v13.400c0 .8-.8 1.200-1.400.7L4.400 12.800H1c-.5 0-1-.4-1-1V8.200c0-.6.5-1 1-1z" />
      {bars.map(([x, h], i) =>
        on ? (
          <rect key={`on${x}`} style={{ ['--i' as string]: i }} x={x} y={10 - h / 2} width="2.400" height={h} rx="1.200" />
        ) : (
          <rect key={x} x={x} y="8.800" width="2.400" height="2.400" rx="1.200" />
        ),
      )}
    </svg>
  )
}

export function SearchIcon({ size = 18 }: { size?: number }) {
  return (
    <svg className="lu" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  )
}

export function PlusIcon() {
  return (
    <svg className="lu" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14M12 5v14" />
    </svg>
  )
}

export function TickIcon() {
  return (
    <svg className="tk" viewBox="0 0 14 12" aria-hidden="true">
      <path d="m1.500 6.500 3.700 3.800L12.500 1.500" />
    </svg>
  )
}

export function BackIcon() {
  return (
    <svg className="bk" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M6 2.500 2.500 6 6 9.500M3 6h6.500a4 4 0 0 1 0 8H6" />
    </svg>
  )
}

/** The hourglass before a time that is close. */
export function GlassIcon() {
  return (
    <svg className="glass" viewBox="0 0 7 10">
      <path d="M0 0h7L3.5 5 7 10H0l3.5-5z" />
    </svg>
  )
}

/** The swallowtail end of the late flag. */
export function NotchIcon() {
  return (
    <svg viewBox="0 0 9 21" preserveAspectRatio="none">
      <path d="M0 0h9L2 10.5 9 21H0z" />
    </svg>
  )
}

/** The zigzag under a field with a wrong answer. */
export function ZigLine() {
  return (
    <svg viewBox="0 0 320 7" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0 6${'l5-5 5 5'.repeat(32)}`} />
    </svg>
  )
}

export function DotsIcon() {
  return (
    <svg viewBox="0 0 4 18" width="4" height="18" aria-hidden="true">
      <path fill="currentColor" d="M0 0h4v4H0zM0 7h4v4H0zM0 14h4v4H0z" />
    </svg>
  )
}

export function TornEdge() {
  return (
    <svg className="torn" viewBox="0 0 320 9" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0 0v2${'l5 6 5-6'.repeat(32)}V0z`} />
    </svg>
  )
}

// The logo's pixels, written column by column from the bottom up.
const LOADING_CELLS = MARKS.logo
  .flatMap((row, j) => [...row].flatMap((q, i) => (q === '#' ? [[i, j]] : [])))
  .sort((a, b) => a[0] - b[0] || b[1] - a[1])

/** The prototype's loading(): the logo writing itself over three bars. */
export function Loading() {
  return (
    <div className="load" role="status" aria-label="Loading">
      <svg viewBox="0 0 5 5" shapeRendering="crispEdges">
        {LOADING_CELLS.map(([i, j], n) => (
          <rect key={n} x={i} y={j} width=".86" height=".86" style={{ ['--i' as string]: n }} />
        ))}
      </svg>
      <i />
      <i />
      <i />
    </div>
  )
}
