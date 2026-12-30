/** The shapes every drawing is made of (prototype/viz.js: R, pixels, svg). */
import type { ReactNode, SVGProps } from 'react'
import { MARKS, runs } from '../../design/marks'
import type { MarkId } from '../../design/marks'
import { round2 } from './geometry'

export function R({ x, y, w, h, fill, ...rest }: { x: number; y: number; w: number; h: number; fill: string } & Omit<SVGProps<SVGRectElement>, 'x' | 'y' | 'fill'>) {
  return <rect x={round2(x)} y={round2(y)} width={round2(w)} height={round2(h)} fill={fill} {...rest} />
}

/** A pixel mark, each row merged into runs so no hairlines show between pixels. */
export function Pixels({ id, x, y, size, fill }: { id: MarkId; x: number; y: number; size: number; fill: string }) {
  return runs(MARKS[id]).map((r) => <R key={`${r.x}-${r.y}`} x={x + r.x * size} y={y + r.y * size} w={r.w * size} h={size} fill={fill} />)
}

/** A drawing with soft edges and its words for screen readers. */
export function Soft({ w, h, label, children }: { w: number; h: number; label: string; children: ReactNode }) {
  return (
    <svg className="soft" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} shapeRendering="auto">
      {children}
    </svg>
  )
}
