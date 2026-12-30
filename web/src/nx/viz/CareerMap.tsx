/** VIZ.map: four lines, one stop per certificate; a solid stop is earned, the train is what you are on now. */
import { Fragment } from 'react'
import { CAREER_LINES, cssC as c, mapLayout, mapX } from './geometry'
import type { CareerLine, CareerStop } from './geometry'
import { Soft } from './shapes'

const COLOURS: Record<CareerLine, string> = { offensive: c('f4'), defensive: c('f3'), networking: c('text'), ai: c('accent') }
const BANDS = ['starter', 'intermediate', 'advanced']

/** `live` is the page's map; without it the lines are drawn heavier, for posters. */
export function CareerMap({ lines, live = true }: { lines: Record<CareerLine, readonly CareerStop[]>; live?: boolean }) {
  const map = mapLayout(lines)
  const sc = live ? 1 : 1.5
  return (
    <Soft w={map.width} h={map.height} label="Career map: four lines of certificates">
      {live &&
        BANDS.map((words, i) => {
          const x = mapX(map.first[i]) - 48
          return (
            <Fragment key={words}>
              <path d={`M${x} 0V${map.height}`} stroke={c('strong')} strokeWidth="1.500" strokeDasharray="3 7" />
              <text x={x + 10} y="14" fill={c('muted')} fontSize="13.500">
                {words}
              </text>
            </Fragment>
          )
        })}
      {CAREER_LINES.map((key, i) => {
        const stops = map.stops(key)
        if (!stops.length) return null
        const last = stops[stops.length - 1]
        const far = Math.max(-1, ...stops.map((s, j) => (s.status >= 2 ? j : -1)))
        const tx = 26 + i * 9
        const oy = map.height / 2
        const y0 = map.y(i, 0)
        const dir = y0 < oy ? -1 : 1
        const path = (upto: number) => {
          let d = `M${tx} ${oy}V${y0 - dir * 18}Q${tx} ${y0} ${tx + 18} ${y0}`
          let z = 0
          for (const s of stops) {
            if (s.slot > upto) break
            const nz = map.zone(s.slot)
            if (nz > z) {
              const bx = mapX(map.first[nz]) - 58
              for (; z < nz; z++) d += `H${bx - (nz - z - 1) * 24}l24 -24`
            }
            d += `H${s.x}`
          }
          return d
        }
        const col = COLOURS[key]
        return (
          <Fragment key={key}>
            <path d={path(Infinity)} fill="none" stroke={col} strokeWidth={4 * sc} strokeDasharray={`${1.5 * sc} ${8 * sc}`} strokeLinecap="round" opacity=".75" />
            {far >= 0 && <path className="line" pathLength="1" d={path(stops[far].slot)} fill="none" stroke={col} strokeWidth={9 * sc} strokeLinejoin="round" />}
            <path d={`M${last.x} ${last.y - 11 * sc}v${22 * sc}`} stroke={col} strokeWidth={5 * sc} />
            {stops.map((s) => {
              const dot = (r: number, fill: string, ring?: { stroke: string; strokeWidth: number }) => <circle cx={s.x} cy={s.y} r={r * sc} fill={fill} {...ring} />
              if (s.status === 3)
                return (
                  <Fragment key={s.index}>
                    {dot(14, col)}
                    <path d={`M${s.x - 6 * sc} ${s.y}l${4.5 * sc} ${4.5 * sc} ${8 * sc} ${-9 * sc}`} fill="none" stroke={c('bg')} strokeWidth={3 * sc} strokeLinecap="round" strokeLinejoin="round" />
                  </Fragment>
                )
              if (s.status === 1) return <Fragment key={s.index}>{dot(10, c('bg'), { stroke: col, strokeWidth: 4 * sc })}</Fragment>
              if (s.status === 0) return <Fragment key={s.index}>{dot(6.5, c('bg'), { stroke: col, strokeWidth: 2.5 * sc })}</Fragment>
              return (
                <g key={s.index} className="train" transform={`translate(${s.x} ${s.y}) scale(${sc})`}>
                  <rect x="-31" y="-14" width="56" height="26" rx="7" fill={col} stroke={c('bg')} strokeWidth="3" />
                  <path d="M11-11h6q5 0 6 5l1 6H11z" fill={c('bg')} />
                  <path d="M-25-8h8v8h-8zM-13-8h8v8h-8zM-1-8h8v8h-8z" fill={c('bg')} />
                  <circle cx="-20" cy="13" r="4" fill={col} />
                  <circle cx="14" cy="13" r="4" fill={col} />
                </g>
              )
            })}
          </Fragment>
        )
      })}
      <rect x="14" y={map.height / 2 - 17} width="50" height="34" rx="17" fill={c('bg')} stroke={c('text')} strokeWidth="4" />
      {live && (
        <text x="39" y={map.height / 2 + 5} textAnchor="middle" fontSize="14" fontWeight="600" fill={c('text')}>
          you
        </text>
      )}
    </Soft>
  )
}
