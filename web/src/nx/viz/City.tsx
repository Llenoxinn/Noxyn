/** VIZ.city: a block of focus is a building, and every lit window is one minute. */
import { Fragment } from 'react'
import type { CourseId } from '../../design/themes'
import { cityScale, cssC as c, seed } from './geometry'
import { R, Soft } from './shapes'

export interface CityBlock {
  /** Null for a block with no course. */
  course: CourseId | null
  minutes: number
  /** The word under its group: "Tue", "today". Blocks of one day stand together. */
  day: string
}

/** The lit windows at night. The prototype writes this one colour outright; no theme token holds it. */
const LAMP = '#ffe9a8'

interface CityProps {
  blocks: CityBlock[]
  width?: number
  height?: number
  labels?: boolean
  /** Night, on the focus scene. */
  dark?: boolean
}

export function City({ blocks, width = 560, height = 210, labels = false, dark = false }: CityProps) {
  const days = [...new Set(blocks.map((b) => b.day))]
  const { gap, width: bw, space, floor, floorHeight: fh } = cityScale(width, height, Math.max(1, blocks.length), Math.max(1, days.length), Math.max(0, ...blocks.map((b) => b.minutes)), labels)
  const wn = bw / 5
  let x = 0
  const groups = days.map((day, gi) => {
    const x0 = x
    const buildings = blocks
      .filter((b) => b.day === day)
      .map(({ course, minutes: m }, i) => {
        const bh = Math.ceil(m / 5) * fh + fh * 0.5
        const y = floor - bh
        const k = Math.floor(seed(gi * 9 + i * 5 + m) * 4)
        const col = c(course ?? 'strong')
        const left = x
        x += bw + space
        return (
          <g key={i} className="bldg" style={{ ['--i' as string]: gi * 2 + i }}>
            <R x={left} y={y} w={bw} h={bh} fill={col} />
            {k === 0 ? (
              <>
                <R x={left + bw * 0.2} y={y - bw * 0.16} w={bw * 0.6} h={bw * 0.17} fill={col} />
                <R x={left + bw * 0.47} y={y - bw * 0.62} w={bw * 0.06} h={bw * 0.5} fill={col} />
              </>
            ) : k === 1 ? (
              <path d={`M${left} ${y + 0.3}L${left + bw / 2} ${y - bw * 0.36}L${left + bw} ${y + 0.3}Z`} fill={col} />
            ) : k === 2 ? (
              <>
                <R x={left + bw * 0.16} y={y - bw * 0.34} w={bw * 0.3} h={bw * 0.26} fill={col} rx={bw * 0.04} />
                <R x={left + bw * 0.2} y={y - bw * 0.1} w={bw * 0.05} h={bw * 0.12} fill={col} />
                <R x={left + bw * 0.37} y={y - bw * 0.1} w={bw * 0.05} h={bw * 0.12} fill={col} />
              </>
            ) : (
              <R x={left} y={y - bw * 0.22} w={bw * 0.55} h={bw * 0.23} fill={col} />
            )}
            {Array.from({ length: m }, (_, q) => (
              <R key={q} x={left + (q % 5) * wn + wn * 0.24} y={floor - (Math.floor(q / 5) + 1) * fh + fh * 0.16} w={wn * 0.52} h={fh * 0.56} fill={dark ? LAMP : c('bg')} />
            ))}
          </g>
        )
      })
    const label = labels ? (
      <text x={(x0 + x - space) / 2} y={height - 5} fontSize="13" textAnchor="middle" fill={c('muted')}>
        {day}
      </text>
    ) : null
    x += gap - space
    return (
      <Fragment key={day}>
        {buildings}
        {label}
      </Fragment>
    )
  })
  return (
    <Soft w={width} h={height} label="Focus over the last seven days. Each building is one block, each window one minute.">
      {groups}
      <R x={0} y={floor} w={width} h={2.5} fill={c(dark ? 'bartext' : 'text')} opacity={dark ? '.4' : undefined} />
    </Soft>
  )
}
