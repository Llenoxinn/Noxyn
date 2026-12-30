/** VIZ.rack: each plaque is one solve, longer for harder ones, like the name boards in a real dojo. */
import { Fragment } from 'react'
import type { MarkId } from '../../design/marks'
import { cssC as c } from './geometry'
import { Pixels, R, Soft } from './shapes'

export interface RackRow {
  id: MarkId
  /** The difficulty (1 to 5) of each solve, oldest first. The row shows the latest 14. */
  levels: number[]
}

const MAX = 14

export function Rack({ rows, width = 640, height = 210, cols = 3 }: { rows: RackRow[]; width?: number; height?: number; cols?: number }) {
  const cw = width / cols
  const rh = height / Math.max(1, Math.ceil(rows.length / cols))
  return (
    <Soft w={width} h={height} label="Solved challenges by category. Longer plaques were harder.">
      {rows.map(({ id, levels }, i) => {
        const x = (i % cols) * cw
        const y = Math.floor(i / cols) * rh + rh * 0.24
        const st = (cw - rh * 0.16) / MAX
        const u = (rh * 0.62) / 5
        const shown = levels.slice(-MAX)
        return (
          <Fragment key={id}>
            <Pixels id={id} x={x} y={y - rh * 0.22} size={(rh * 0.17) / 7} fill={c('text')} />
            <R x={x} y={y} w={cw - rh * 0.16} h={rh * 0.028} fill={c('text')} />
            {Array.from({ length: MAX }, (_, k) => {
              const px = x + k * st + st * 0.16
              const pw = st * 0.68
              const lv = shown[k]
              if (!lv) return <R key={k} x={px + pw * 0.38} y={y} w={pw * 0.24} h={rh * 0.06} fill={c('strong')} />
              const ph = u * (lv * 0.74 + 1.1)
              return (
                <g key={k} className="plaque" style={{ ['--i' as string]: k + i * 2 }}>
                  <R x={px + pw * 0.42} y={y} w={pw * 0.16} h={rh * 0.09} fill={c('text')} />
                  <rect x={px} y={y + rh * 0.08} width={pw} height={ph} rx={pw * 0.16} fill={c(lv > 3 ? 'f4' : lv > 1 ? 'f3' : 'f2')} />
                  <R x={px + pw * 0.4} y={y + rh * 0.115} w={pw * 0.2} h={pw * 0.2} fill={c('bg')} />
                </g>
              )
            })}
          </Fragment>
        )
      })}
    </Soft>
  )
}
