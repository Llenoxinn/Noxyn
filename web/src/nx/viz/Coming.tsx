/** VIZ.coming: a column of cards for each of the next 14 days. */
import { cssC as c, seed, sheetHeight } from './geometry'
import { Soft } from './shapes'

export function Coming({ counts, width = 560, height = 130 }: { counts: number[]; width?: number; height?: number }) {
  const cw = width / 14
  const sh = sheetHeight(height, 13, Math.max(0, ...counts))
  return (
    <Soft w={width} h={height} label="Cards due over the next 14 days">
      {counts.map((n, i) =>
        Array.from({ length: n }, (_, k) => (
          <rect
            key={`${i}-${k}`}
            x={(i * cw + (seed(i * 7 + k) - 0.5) * 3 + 2).toFixed(1)}
            y={(height - (k + 1) * sh).toFixed(1)}
            width={(cw * 0.72).toFixed(1)}
            height={(sh * 0.62).toFixed(1)}
            rx="1.5"
            fill={c(i ? 'f3' : 'accent')}
          />
        )),
      )}
    </Soft>
  )
}
