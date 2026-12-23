/** VIZ.belt: the roll is what is left before the next belt; pushing it lays one stitch a day. */
import { Fragment } from 'react'
import type { CSSProperties } from 'react'
import { BELT_FLOOR as F, BELT_GOAL as G, beltRoll, beltX as X, cssC as c } from './geometry'
import { R } from './shapes'

interface BeltProps {
  /** Challenges solved on each day in a row, oldest first; at most 30, the days the drawing covers. */
  days: number[]
  /** Day numbers and flag names. */
  labels?: boolean
  /** A viewBox window onto part of the scene. */
  crop?: string
}

const FLAGS: [number, string][] = [[7, '7 days'], [14, '14 days'], [21, '21 days']]

export function Belt({ days, labels = false, crop }: BeltProps) {
  const D = days.length
  const { xr, r, cx, cy } = beltRoll(D)
  const o = xr - 324
  const text = (x: number, y: number, words: string | number, style?: CSSProperties) =>
    labels ? (
      <text x={x} y={y} fill={c('muted')} fontSize="13" textAnchor="middle" style={style}>
        {words}
      </text>
    ) : null
  /** A limb of the man: the outline, then the fill over it. */
  const limb = (d: string, outline: number, inner: number, col = c('surface')) => (
    <>
      <path d={d} fill="none" stroke={c('text')} strokeWidth={outline} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={col} strokeWidth={inner} strokeLinecap="round" strokeLinejoin="round" />
    </>
  )

  let spiral = ''
  for (let a = 0, k = 0; k < 90; k++, a += 0.3) {
    const q = 5 + ((r - 8) * k) / 90
    spiral += (k ? 'L' : 'M') + (cx + Math.cos(a) * q).toFixed(1) + ' ' + (cy + Math.sin(a) * q).toFixed(1)
  }

  return (
    <svg className="soft belt-scene" viewBox={crop || '0 0 870 206'} role="img" aria-label={`Day ${D} of 30 towards the next belt`}>
      <circle cx="774" cy="112" r="92" fill={c('f1')} />
      <path d={`M0 ${F + 1}H830`} stroke={c('text')} strokeWidth="2.500" />
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} d={`M${30 + i * 96} ${F + 34 - (i % 2) * 12}h58`} stroke={c('strong')} strokeWidth="2" strokeLinecap="round" opacity={labels ? '0' : undefined} />
      ))}
      {Array.from({ length: G + 1 }, (_, d) => (d > D ? <path key={d} d={`M${X(d)} ${F + 2}v${d % 5 ? 6 : 12}`} stroke={c('strong')} strokeWidth="2" /> : null))}
      {[5, 10, 15, 20, 25].map((d) => (
        <Fragment key={d}>{text(X(d), F + 30, d)}</Fragment>
      ))}
      {/* the gate at day 30 with the next belt on it */}
      <g fill={c('accent')}>
        <path d="M716 66c18 7 38 8 58 8s40-1 58-8l-4 15H720z" />
        <path d="M724 92h100v9H724zM736 80h10v88h-10zM802 80h10v88h-10z" />
      </g>
      <path d="M752 101v34M796 101v34" stroke={c('text')} strokeWidth="2" />
      <path d="M748 128h52v12h-52z" fill={c('f3')} />
      <path d="M768 124h13v20h-13zM767 142l-9 22h10l8-20zM782 142l9 22h-10l-8-20z" fill={c('f3')} stroke={c('bg')} strokeWidth="1.500" />
      {text(774, F + 30, 'day 30, next belt', { fontWeight: 600, fill: c('text') })}
      {/* belt already unrolled */}
      <R x={8} y={F - 15} w={xr - 8 + r * 0.3} h={15} fill={c('belt')} rx="2" />
      {days.map((n, i) => {
        const x = X(i) + 5
        const hh = 3 + n * 1.5
        return <path key={i} className="stitch" style={{ ['--i' as string]: i }} d={`M${x + 3} ${F - 7.5 - hh}h8l-4 ${hh * 2}h-8z`} fill={c(i === D - 1 ? 'pop' : 'f3')} stroke={c('belt')} strokeWidth="1" />
      })}
      {/* stripes earned on the way */}
      {FLAGS.map(([d, words]) =>
        D - d > 7 || d - D > 4 ? (
          <Fragment key={d}>
            <path d={`M${X(d)} ${F}v-93`} stroke={c('text')} strokeWidth="2.500" />
            <path d={`M${X(d)} ${F - 93}h-34l7 9-7 9h34z`} fill={c(d < D ? 'accent' : 'bg')} stroke={c('text')} strokeWidth="2.500" strokeLinejoin="round" />
            {text(X(d) - 17, F - 100, words)}
          </Fragment>
        ) : null,
      )}
      {/* roll */}
      <g className="roll" style={{ transformOrigin: `${cx}px ${cy}px` }}>
        <circle cx={cx} cy={cy} r={r} fill={c('belt')} />
        <path d={spiral} fill="none" stroke={c('f3')} strokeWidth="2" strokeOpacity=".75" />
        <circle cx={cx} cy={cy} r="4" fill={c('pop')} />
      </g>
      {/* the one pushing it */}
      <g className="pusher">
        <g transform={`translate(${o} 0)`}>
          {limb('M262 74Q276 88 293 100', 15, 10)}
          {limb('M222 112L200 130 178 143', 20, 15)}
          {limb('M222 112L246 126 236 143', 20, 15)}
          {limb('M222 108L254 72', 31, 26)}
          <path d="M207 99l27 18" stroke={c('text')} strokeWidth="8" />
          <path d="M212 104l-20 3M212 106l-15 13" stroke={c('text')} strokeWidth="5" strokeLinecap="round" />
          <path d="M243 62l3 20 14 5" fill="none" stroke={c('text')} strokeWidth="2" />
          {limb('M256 74Q272 80 290 84', 15, 10)}
          <circle cx="273" cy="49" r="16" fill={c('surface')} stroke={c('text')} strokeWidth="2.500" />
          <path d="M258 44a16 16 0 0 1 27-7l-4 5z" fill={c('text')} />
          <circle cx="262" cy="30" r="5.500" fill={c('text')} />
          <path d="M257 45l31 1" stroke={c('accent')} strokeWidth="5" />
          <path d="M258 45q-12-6-22 1M258 47q-10 2-16 10" fill="none" stroke={c('accent')} strokeWidth="3.500" strokeLinecap="round" />
          <path d="M279 52l5 2-5 2.500M283 60h-6" fill="none" stroke={c('text')} strokeWidth="2" strokeLinecap="round" />
          <circle cx="293" cy="92" r="5" fill={c('surface')} stroke={c('text')} strokeWidth="2.500" />
          <path d="M172 148.500h18M230 148.500h18" stroke={c('text')} strokeWidth="9" strokeLinecap="round" />
          <path d="M296 26l5-7M302 36l8-4" stroke={c('text')} strokeWidth="2" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  )
}
