import type { CourseId } from '../../design/themes'

interface FocusTowerProps {
  lit: number
  total: number
  courseToken?: CourseId | null
  running?: boolean
}

/** The building under construction: every minute lights a window, and the crane clears when the last one lights. */
export function FocusTower({ lit, total, courseToken = null, running = false }: FocusTowerProps) {
  const rows = Math.max(1, Math.ceil(total / 5))
  const width = 210
  const floorHeight = Math.min(38, 290 / rows)
  const height = rows * floorHeight + 20
  const y0 = 96

  return (
    <svg className="tower" viewBox={`0 0 300 ${height + y0 + 2}`} aria-hidden="true">
      <g className="crane" stroke="var(--bartext)" strokeWidth={3} fill="none" opacity={lit >= total ? 0 : 0.55}>
        <path d={`M250 ${height + y0}V14M250 24H70M250 14l-60 10M250 14l34 10H250M284 24v14`} />
        <path className="hook" d="M110 24v34" />
      </g>
      <path d={`M20 ${y0}h${width}v${height + 2}H20z`} fill={`var(--${courseToken ?? 'strong'})`} />
      <path d={`M20 ${y0}h${width}v7H20z`} fill="rgba(0, 0, 0, 0.25)" />
      {Array.from({ length: total }, (_, i) => {
        const cls = i < lit ? 'lit' : i === Math.floor(lit) && running ? 'cur' : undefined
        return (
          <rect
            key={i}
            className={cls}
            x={36 + (i % 5) * 37}
            y={height + y0 - (Math.floor(i / 5) + 1) * floorHeight}
            width={30}
            height={floorHeight * 0.66}
            rx={1.5}
          />
        )
      })}
      <path d={`M0 ${height + y0}H300`} stroke="var(--bartext)" strokeWidth={3} opacity={0.4} />
    </svg>
  )
}
