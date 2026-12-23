/** VIZ.piles: each sheet is three cards, seen from the side. */
import { cssC as c, seed, sheetHeight } from './geometry'
import { Soft } from './shapes'

const FILLS = ['f2', 'f2', 'f3', 'f3', 'f4']

interface PilesProps {
  /** Cards in each of the five boxes. */
  boxes: number[]
  width?: number
  height?: number
  /** The box to draw dark, or -1. */
  hot?: number
}

export function Piles({ boxes, width = 560, height = 150, hot = -1 }: PilesProps) {
  const cw = width / 5
  const pw = cw * 0.72
  const sh = sheetHeight(height, 24, Math.max(0, ...boxes.map((n) => Math.round(n / 3))))
  return (
    <Soft w={width} h={height} label="Cards in each of the five boxes">
      {boxes.map((n, i) =>
        Array.from({ length: Math.round(n / 3) }, (_, k) => (
          <rect
            key={`${i}-${k}`}
            className="sheet"
            style={{ ['--i' as string]: k }}
            x={(i * cw + 4 + (seed(i * 31 + k) - 0.5) * cw * 0.1).toFixed(1)}
            y={(height - (k + 1) * sh).toFixed(1)}
            width={pw.toFixed(1)}
            height={(sh * 0.68).toFixed(1)}
            rx={(sh * 0.2).toFixed(1)}
            fill={c(i === hot ? 'text' : FILLS[i])}
          />
        )),
      )}
    </Soft>
  )
}
