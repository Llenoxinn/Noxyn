/** VIZ.week: the week as square cells, 7:00 to 22:00, one column a day from Monday. */
import { Fragment } from 'react'
import type { CourseId } from '../../design/themes'
import { cssC as c } from './geometry'
import { Pixels, R, Soft } from './shapes'

/** Hours are decimal (14.5 is 14:30); `day` is 0 for Monday. */
export interface WeekClass {
  course: CourseId | null
  day: number
  from: number
  to: number
}
export type WeekPlan = Omit<WeekClass, 'course'>
/** A deadline. */
export interface WeekDue {
  day: number
  at: number
}

const FIRST = 7
const LAST = 22
/** Keeps a time inside the drawing: 23:59 sits on the bottom edge instead of below it. */
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

interface WeekProps {
  classes: WeekClass[]
  plans: WeekPlan[]
  due: WeekDue[]
  /** What a screen reader calls it, e.g. "The week of 8 March". */
  label: string
  width?: number
  height?: number
}

export function Week({ classes, plans, due, label, width = 560, height = 300 }: WeekProps) {
  const cw = width / 7
  const u = height / (LAST - FIRST)
  const inside = (b: WeekPlan) => {
    const from = clamp(b.from, FIRST, LAST - 0.5)
    return { y: (from - FIRST) * u, h: (clamp(b.to, from + 0.5, LAST) - from) * u }
  }
  return (
    <Soft w={width} h={height} label={label}>
      {Array.from({ length: 7 }, (_, d) =>
        Array.from({ length: LAST - FIRST }, (_, t) =>
          Array.from({ length: 3 }, (_, q) => <R key={`${d}-${t}-${q}`} x={d * cw + q * (cw * 0.31)} y={t * u} w={cw * 0.28} h={u * 0.86} fill={c('f0')} rx="1.5" />),
        ),
      )}
      {plans.map((p, i) => {
        const { y, h } = inside(p)
        return <R key={i} x={p.day * cw} y={y} w={cw * 0.9} h={h - u * 0.14} fill={c('f2')} rx="2.5" />
      })}
      {classes.map((k, i) => {
        const { y, h } = inside(k)
        const size = Math.min(cw * 0.34, h * 0.7) / 7
        return (
          <Fragment key={i}>
            <R x={k.day * cw} y={y} w={cw * 0.9} h={h - u * 0.14} fill={c(k.course ?? 'strong')} rx="2.5" />
            {k.course && <Pixels id={k.course} x={k.day * cw + cw * 0.07} y={y + u * 0.13} size={size} fill={c(`on-${k.course}`)} />}
          </Fragment>
        )
      })}
      {due.map((t, i) => (
        <R key={i} x={t.day * cw + cw * 0.74} y={(clamp(t.at, FIRST + 0.3, LAST - 0.3) - FIRST) * u - u * 0.3} w={u * 0.56} h={u * 0.56} fill={c('text')} rx="1" stroke={c('bg')} strokeWidth="1.5" />
      ))}
    </Soft>
  )
}
