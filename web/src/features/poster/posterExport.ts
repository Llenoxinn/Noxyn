import { MARKS, runs } from '../../design/marks'
import type { MarkId } from '../../design/marks'
import { palette } from '../../design/themes'
import type { ThemeName } from '../../design/themes'
import { formatManila } from '../../lib/dates'
import {
  BELT_FLOOR,
  BELT_GOAL,
  CAREER_LINES,
  beltRoll,
  beltX,
  cityScale,
  mapLayout,
  mapX,
  round2,
  seed,
  sheetHeight,
} from '../../nx/viz/geometry'
import { PART_META, SIZES, buildPosterContent, buildPosterVizData } from './posterData'
import type { PosterData, PosterFormat, PosterKind, PosterPart, PosterSize, PosterVizData } from './posterData'

export interface PosterOptions {
  kind: PosterKind
  size: PosterSize
  theme: ThemeName
  fmt?: PosterFormat
  head: string
  name: string
  show: {
    stats: boolean
    credit: boolean
    name: boolean
  }
}

type ColourFn = (token: string) => string

const R = (x: number, y: number, w: number, h: number, fill: string, extra = '') =>
  `<rect x="${round2(x)}" y="${round2(y)}" width="${round2(w)}" height="${round2(h)}" fill="${fill}"${extra ? ` ${extra}` : ''}/>`

function pixels(id: MarkId, x: number, y: number, size: number, fill: string): string {
  return runs(MARKS[id])
    .map((r) => R(x + r.x * size, y + r.y * size, r.w * size, size, fill))
    .join('')
}

function wrapSvg(viewW: number, viewH: number, width: number, height: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${round2(width)}" height="${round2(height)}" preserveAspectRatio="xMinYMid meet" viewBox="0 0 ${viewW} ${viewH}" shape-rendering="auto">${body}</svg>`
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

function weekSvg(c: ColourFn, viz: PosterVizData['week'], w: number, h: number): string {
  const FIRST = 7
  const LAST = 22
  const cw = w / 7
  const u = h / (LAST - FIRST)
  let body = ''

  for (let d = 0; d < 7; d++) {
    for (let t = 0; t < LAST - FIRST; t++) {
      for (let q = 0; q < 3; q++) {
        body += R(d * cw + q * (cw * 0.31), t * u, cw * 0.28, u * 0.86, c('f0'), 'rx="1.5"')
      }
    }
  }

  for (const p of viz.plans) {
    const from = clamp(p.from, FIRST, LAST - 0.5)
    const to = clamp(p.to, from + 0.5, LAST)
    body += R(p.day * cw, (from - FIRST) * u, cw * 0.9, (to - from) * u - u * 0.14, c('f2'), 'rx="2.5"')
  }

  for (const k of viz.classes) {
    const from = clamp(k.from, FIRST, LAST - 0.5)
    const to = clamp(k.to, from + 0.5, LAST)
    const bh = (to - from) * u
    const s = Math.min(cw * 0.34, bh * 0.7) / 7
    body += R(k.day * cw, (from - FIRST) * u, cw * 0.9, bh - u * 0.14, c(k.course ?? 'strong'), 'rx="2.5"')
    if (k.course) {
      body += pixels(k.course, k.day * cw + cw * 0.07, (from - FIRST) * u + u * 0.13, s, c(`on-${k.course}`))
    }
  }

  for (const t of viz.due) {
    const at = clamp(t.at, FIRST + 0.3, LAST - 0.3)
    body += R(t.day * cw + cw * 0.74, (at - FIRST) * u - u * 0.3, u * 0.56, u * 0.56, c('text'), `rx="1" stroke="${c('bg')}" stroke-width="1.5"`)
  }

  return body
}

function pilesSvg(c: ColourFn, boxes: number[], w: number, h: number): string {
  const fills = ['f2', 'f2', 'f3', 'f3', 'f4']
  const cw = w / 5
  const pw = cw * 0.72
  const sh = sheetHeight(h, 24, Math.max(0, ...boxes.map((n) => Math.round(n / 3))))
  let body = ''
  boxes.forEach((n, i) => {
    for (let k = 0; k < Math.round(n / 3); k++) {
      body += `<rect x="${(i * cw + 4 + (seed(i * 31 + k) - 0.5) * cw * 0.1).toFixed(1)}" y="${(h - (k + 1) * sh).toFixed(1)}" width="${pw.toFixed(1)}" height="${(sh * 0.68).toFixed(1)}" rx="${(sh * 0.2).toFixed(1)}" fill="${c(fills[i])}"/>`
    }
  })
  return body
}

function comingSvg(c: ColourFn, counts: number[], w: number, h: number): string {
  const cw = w / 14
  const sh = sheetHeight(h, 13, Math.max(0, ...counts))
  let body = ''
  counts.forEach((n, i) => {
    for (let k = 0; k < n; k++) {
      body += `<rect x="${(i * cw + (seed(i * 7 + k) - 0.5) * 3 + 2).toFixed(1)}" y="${(h - (k + 1) * sh).toFixed(1)}" width="${(cw * 0.72).toFixed(1)}" height="${(sh * 0.62).toFixed(1)}" rx="1.5" fill="${c(i ? 'f3' : 'accent')}"/>`
    }
  })
  return body
}

function beltSvg(c: ColourFn, daysInput: number[]): string {
  const days = daysInput.slice(0, BELT_GOAL)
  const D = days.length
  const { xr, r, cx, cy } = beltRoll(D)
  const F = BELT_FLOOR
  const o = xr - 324
  const limb = (d: string, outline: number, inner: number, col = c('surface')) =>
    `<path d="${d}" fill="none" stroke="${c('text')}" stroke-width="${outline}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${inner}" stroke-linecap="round" stroke-linejoin="round"/>`

  let b = `<circle cx="774" cy="112" r="92" fill="${c('f1')}"/><path d="M0 ${F + 1}H830" stroke="${c('text')}" stroke-width="2.500"/>`
  for (let i = 0; i < 9; i++) {
    b += `<path d="M${30 + i * 96} ${F + 34 - (i % 2) * 12}h58" stroke="${c('strong')}" stroke-width="2" stroke-linecap="round"/>`
  }
  for (let d = 0; d <= BELT_GOAL; d++) {
    if (d > D) b += `<path d="M${beltX(d)} ${F + 2}v${d % 5 ? 6 : 12}" stroke="${c('strong')}" stroke-width="2"/>`
  }

  b += `<g fill="${c('accent')}"><path d="M716 66c18 7 38 8 58 8s40-1 58-8l-4 15H720z"/><path d="M724 92h100v9H724zM736 80h10v88h-10zM802 80h10v88h-10z"/></g>`
  b += `<path d="M752 101v34M796 101v34" stroke="${c('text')}" stroke-width="2"/><path d="M748 128h52v12h-52z" fill="${c('f3')}"/><path d="M768 124h13v20h-13zM767 142l-9 22h10l8-20zM782 142l9 22h-10l-8-20z" fill="${c('f3')}" stroke="${c('bg')}" stroke-width="1.500"/>`

  b += R(8, F - 15, xr - 8 + r * 0.3, 15, c('belt'), 'rx="2"')
  days.forEach((n, i) => {
    const x = beltX(i) + 5
    const hh = 3 + n * 1.5
    b += `<path d="M${x + 3} ${F - 7.5 - hh}h8l-4 ${hh * 2}h-8z" fill="${c(i === D - 1 ? 'pop' : 'f3')}" stroke="${c('belt')}" stroke-width="1"/>`
  })

  for (const d of [7, 14, 21]) {
    if (D - d > 7 || d - D > 4) {
      b += `<path d="M${beltX(d)} ${F}v-93" stroke="${c('text')}" stroke-width="2.500"/><path d="M${beltX(d)} ${F - 93}h-34l7 9-7 9h34z" fill="${c(d < D ? 'accent' : 'bg')}" stroke="${c('text')}" stroke-width="2.500" stroke-linejoin="round"/>`
    }
  }

  let spiral = ''
  for (let a = 0, k = 0; k < 90; k++, a += 0.3) {
    const q = 5 + ((r - 8) * k) / 90
    spiral += (k ? 'L' : 'M') + (cx + Math.cos(a) * q).toFixed(1) + ' ' + (cy + Math.sin(a) * q).toFixed(1)
  }
  b += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c('belt')}"/><path d="${spiral}" fill="none" stroke="${c('f3')}" stroke-width="2" stroke-opacity=".75"/><circle cx="${cx}" cy="${cy}" r="4" fill="${c('pop')}"/>`

  b +=
    `<g transform="translate(${o} 0)">` +
    limb('M262 74Q276 88 293 100', 15, 10) +
    limb('M222 112L200 130 178 143', 20, 15) +
    limb('M222 112L246 126 236 143', 20, 15) +
    limb('M222 108L254 72', 31, 26) +
    `<path d="M207 99l27 18" stroke="${c('text')}" stroke-width="8"/><path d="M212 104l-20 3M212 106l-15 13" stroke="${c('text')}" stroke-width="5" stroke-linecap="round"/><path d="M243 62l3 20 14 5" fill="none" stroke="${c('text')}" stroke-width="2"/>` +
    limb('M256 74Q272 80 290 84', 15, 10) +
    `<circle cx="273" cy="49" r="16" fill="${c('surface')}" stroke="${c('text')}" stroke-width="2.500"/><path d="M258 44a16 16 0 0 1 27-7l-4 5z" fill="${c('text')}"/><circle cx="262" cy="30" r="5.500" fill="${c('text')}"/><path d="M257 45l31 1" stroke="${c('accent')}" stroke-width="5"/><path d="M258 45q-12-6-22 1M258 47q-10 2-16 10" fill="none" stroke="${c('accent')}" stroke-width="3.500" stroke-linecap="round"/><path d="M279 52l5 2-5 2.500M283 60h-6" fill="none" stroke="${c('text')}" stroke-width="2" stroke-linecap="round"/><circle cx="293" cy="92" r="5" fill="${c('surface')}" stroke="${c('text')}" stroke-width="2.500"/><path d="M172 148.500h18M230 148.500h18" stroke="${c('text')}" stroke-width="9" stroke-linecap="round"/><path d="M296 26l5-7M302 36l8-4" stroke="${c('text')}" stroke-width="2" stroke-linecap="round"/></g>`

  return b
}

function rackSvg(c: ColourFn, rows: PosterVizData['rack'], w: number, h: number, cols = 3): string {
  const cw = w / cols
  const rowCount = Math.max(1, Math.ceil(rows.length / cols))
  const rh = h / rowCount
  const max = 14
  let b = ''
  rows.forEach(({ id, levels }, i) => {
    const x = (i % cols) * cw
    const y = Math.floor(i / cols) * rh + rh * 0.24
    const st = (cw - rh * 0.16) / max
    const u = (rh * 0.62) / 5
    const shown = levels.slice(-max)
    b += pixels(id, x, y - rh * 0.22, (rh * 0.17) / 7, c('text')) + R(x, y, cw - rh * 0.16, rh * 0.028, c('text'))
    for (let k = 0; k < max; k++) {
      const px = x + k * st + st * 0.16
      const pw = st * 0.68
      const lv = shown[k]
      if (!lv) {
        b += R(px + pw * 0.38, y, pw * 0.24, rh * 0.06, c('strong'))
        continue
      }
      const ph = u * (lv * 0.74 + 1.1)
      b +=
        R(px + pw * 0.42, y, pw * 0.16, rh * 0.09, c('text')) +
        `<rect x="${round2(px)}" y="${round2(y + rh * 0.08)}" width="${round2(pw)}" height="${round2(ph)}" rx="${round2(pw * 0.16)}" fill="${c(lv > 3 ? 'f4' : lv > 1 ? 'f3' : 'f2')}"/>` +
        R(px + pw * 0.4, y + rh * 0.115, pw * 0.2, pw * 0.2, c('bg'))
    }
  })
  return b
}

function citySvg(c: ColourFn, blocks: PosterVizData['city'], w: number, h: number): string {
  const days = [...new Set(blocks.map((b) => b.day))]
  const { gap, width: bw, space, floor, floorHeight: fh } = cityScale(
    w,
    h,
    Math.max(1, blocks.length),
    Math.max(1, days.length),
    Math.max(0, ...blocks.map((b) => b.minutes)),
    false,
  )
  const wn = bw / 5
  let b = ''
  let x = 0
  days.forEach((day, gi) => {
    blocks
      .filter((blk) => blk.day === day)
      .forEach(({ course, minutes: m }, i) => {
        const bh = Math.ceil(m / 5) * fh + fh * 0.5
        const y = floor - bh
        const k = Math.floor(seed(gi * 9 + i * 5 + m) * 4)
        const col = c(course ?? 'strong')
        b += R(x, y, bw, bh, col)
        if (k === 0) {
          b += R(x + bw * 0.2, y - bw * 0.16, bw * 0.6, bw * 0.17, col) + R(x + bw * 0.47, y - bw * 0.62, bw * 0.06, bw * 0.5, col)
        } else if (k === 1) {
          b += `<path d="M${round2(x)} ${round2(y + 0.3)}L${round2(x + bw / 2)} ${round2(y - bw * 0.36)}L${round2(x + bw)} ${round2(y + 0.3)}Z" fill="${col}"/>`
        } else if (k === 2) {
          b +=
            R(x + bw * 0.16, y - bw * 0.34, bw * 0.3, bw * 0.26, col, `rx="${round2(bw * 0.04)}"`) +
            R(x + bw * 0.2, y - bw * 0.1, bw * 0.05, bw * 0.12, col) +
            R(x + bw * 0.37, y - bw * 0.1, bw * 0.05, bw * 0.12, col)
        } else {
          b += R(x, y - bw * 0.22, bw * 0.55, bw * 0.23, col)
        }
        for (let q = 0; q < m; q++) {
          b += R(x + (q % 5) * wn + wn * 0.24, floor - (Math.floor(q / 5) + 1) * fh + fh * 0.16, wn * 0.52, fh * 0.56, c('bg'))
        }
        x += bw + space
      })
    x += gap - space
  })
  b += R(0, floor, w, 2.5, c('text'))
  return b
}

function mapSvg(c: ColourFn, lines: PosterVizData['map']): { width: number; height: number; body: string } {
  const layout = mapLayout(lines)
  const cols = { offensive: c('f4'), defensive: c('f3'), networking: c('text'), ai: c('accent') }
  const sc = 1.5
  let b = ''

  CAREER_LINES.forEach((key, i) => {
    const stops = layout.stops(key)
    if (!stops.length) return
    const last = stops[stops.length - 1]
    const far = Math.max(-1, ...stops.map((s, j) => (s.status >= 2 ? j : -1)))
    const tx = 26 + i * 9
    const oy = layout.height / 2
    const y0 = layout.y(i, 0)
    const dir = y0 < oy ? -1 : 1
    const path = (upto: number) => {
      let d = `M${tx} ${oy}V${y0 - dir * 18}Q${tx} ${y0} ${tx + 18} ${y0}`
      let z = 0
      for (const s of stops) {
        if (s.slot > upto) break
        const nz = layout.zone(s.slot)
        if (nz > z) {
          const bx = mapX(layout.first[nz]) - 58
          for (; z < nz; z++) d += `H${bx - (nz - z - 1) * 24}l24 -24`
        }
        d += `H${s.x}`
      }
      return d
    }

    const col = cols[key]
    b += `<path d="${path(Infinity)}" fill="none" stroke="${col}" stroke-width="${4 * sc}" stroke-dasharray="${1.5 * sc} ${8 * sc}" stroke-linecap="round" opacity=".75"/>`
    if (far >= 0) {
      b += `<path d="${path(stops[far].slot)}" fill="none" stroke="${col}" stroke-width="${9 * sc}" stroke-linejoin="round"/>`
    }
    b += `<path d="M${last.x} ${last.y - 11 * sc}v${22 * sc}" stroke="${col}" stroke-width="${5 * sc}"/>`

    for (const s of stops) {
      const circle = (r: number, f: string, extra = '') => `<circle cx="${s.x}" cy="${s.y}" r="${r * sc}" fill="${f}"${extra ? ` ${extra}` : ''}/>`
      if (s.status === 3) {
        b +=
          circle(14, col) +
          `<path d="M${s.x - 6 * sc} ${s.y}l${4.5 * sc} ${4.5 * sc} ${8 * sc} ${-9 * sc}" fill="none" stroke="${c('bg')}" stroke-width="${3 * sc}" stroke-linecap="round" stroke-linejoin="round"/>`
      } else if (s.status === 1) {
        b += circle(10, c('bg'), `stroke="${col}" stroke-width="${4 * sc}"`)
      } else if (s.status === 0) {
        b += circle(6.5, c('bg'), `stroke="${col}" stroke-width="${2.5 * sc}"`)
      } else {
        b += `<g transform="translate(${s.x} ${s.y}) scale(${sc})"><rect x="-31" y="-14" width="56" height="26" rx="7" fill="${col}" stroke="${c('bg')}" stroke-width="3"/><path d="M11-11h6q5 0 6 5l1 6H11z" fill="${c('bg')}"/><path d="M-25-8h8v8h-8zM-13-8h8v8h-8zM-1-8h8v8h-8z" fill="${c('bg')}"/><circle cx="-20" cy="13" r="4" fill="${col}"/><circle cx="14" cy="13" r="4" fill="${col}"/></g>`
      }
    }
  })

  b += `<rect x="14" y="${layout.height / 2 - 17}" width="50" height="34" rx="17" fill="${c('bg')}" stroke="${c('text')}" stroke-width="4"/>`
  return { width: layout.width, height: layout.height, body: b }
}

export function renderPosterSvg(
  part: PosterPart,
  theme: ThemeName,
  viz: PosterVizData,
  width: number,
  height: number,
  rackCols = 3,
): string {
  const pal = palette(theme)
  const c: ColourFn = (token) => pal[token] ?? pal.text

  switch (part) {
    case 'week':
      return wrapSvg(width, height, width, height, weekSvg(c, viz.week, width, height))
    case 'piles':
      return wrapSvg(width, height, width, height, pilesSvg(c, viz.piles, width, height))
    case 'coming':
      return wrapSvg(width, height, width, height, comingSvg(c, viz.coming, width, height))
    case 'belt':
      return wrapSvg(870, 206, width, height, beltSvg(c, viz.belt))
    case 'rack':
      return wrapSvg(width, height, width, height, rackSvg(c, viz.rack, width, height, rackCols))
    case 'city':
      return wrapSvg(width, height, width, height, citySvg(c, viz.city, width, height))
    case 'map': {
      const m = mapSvg(c, viz.map)
      return wrapSvg(m.width, m.height, width, height, m.body)
    }
  }
}

function loadSvgImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = (err) => reject(err)
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  })
}

export async function drawPoster(canvas: HTMLCanvasElement, options: PosterOptions, data: PosterData): Promise<void> {
  try {
    if (typeof document !== 'undefined' && document.fonts?.load) {
      await Promise.all(
        ['600 60px "Hubot Sans"', '500 30px "Hubot Sans"', '400 30px "Mona Sans"', '600 30px "Mona Sans"'].map((f) =>
          document.fonts.load(f),
        ),
      )
    }
  } catch {
    // FontFaceSet may not exist in jsdom or test environments
  }

  const { width: W, height: H } = SIZES[options.size]
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const content = buildPosterContent(data, options.kind)
  const viz = buildPosterVizData(data)
  const pal = palette(options.theme)
  const c = (n: string) => pal[n] ?? pal.text

  const wide = W > H * 1.3
  const a4 = options.size === 'a4'
  const k = a4 ? 1.45 : 1
  const m = 76 * k

  const type = (
    text: string,
    px: number,
    y: number,
    size: number,
    col: string,
    fam = 'Mona Sans',
    wt = 400,
    align: CanvasTextAlign = 'left',
    stretch?: 'condensed' | 'normal',
  ) => {
    ctx.font = `${wt} ${size}px "${fam}"`
    ctx.fontStretch = stretch || (fam === 'Hubot Sans' ? 'condensed' : 'normal')
    ctx.letterSpacing = fam === 'Hubot Sans' ? `${-size * 0.01}px` : '0px'
    ctx.fillStyle = c(col)
    ctx.textAlign = align
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(text, px, y)
    return ctx.measureText(text).width
  }

  const wrap = (text: string, max: number, size: number, fam: string, wt: number) =>
    text.split('\n').flatMap((par) => {
      ctx.font = `${wt} ${size}px "${fam}"`
      ctx.fontStretch = fam === 'Hubot Sans' ? 'condensed' : 'normal'
      const out = ['']
      for (const word of par.split(' ')) {
        const next = `${out[out.length - 1]} ${word}`.trim()
        if (ctx.measureText(next).width > max && out[out.length - 1]) out.push(word)
        else out[out.length - 1] = next
      }
      return out
    })

  // background
  ctx.fillStyle = c('bg')
  ctx.fillRect(0, 0, W, H)

  // header
  ctx.fillStyle = c('text')
  const s = 6.4 * k
  MARKS.logo.forEach((row, j) => {
    ;[...row].forEach((q, i) => {
      if (q === '#') ctx.fillRect(m + i * s * 1.18, m + j * s * 1.18, s, s)
    })
  })
  type('noxyn', m + 52 * k, m + 28 * k, 32 * k, 'text', 'Hubot Sans', 700)
  const rightLabel = options.show.name && options.name.trim() ? options.name.trim() : formatManila(data.now ?? new Date(), 'EEE d MMM yyyy')
  type(rightLabel, W - m, m + 26 * k, 23 * k, 'muted', 'Mona Sans', 400, 'right')

  // headline + subtitle
  const headText = options.head || content.head
  const colW = wide ? W * 0.36 : W - m * 2
  let hs = (wide ? 92 : options.size === 'square' ? 88 : 124) * k
  let lines: string[] = []
  do {
    lines = wrap(headText, colW, hs, 'Hubot Sans', 600)
    hs -= 4
  } while (lines.length > (wide ? 4 : 3) && hs > 40)
  hs += 4

  let y = m + (wide ? 170 : options.size === 'story' ? 150 : 96) * k + hs * 0.72
  for (const line of lines) {
    type(line, m, y, hs, 'text', 'Hubot Sans', 600)
    y += hs * 1.03
  }
  y -= hs * 0.42
  for (const line of wrap(content.sub, colW, 28 * k, 'Mona Sans', 400)) {
    type(line, m, y, 28 * k, 'muted')
    y += 40 * k
  }

  // stats
  const foot = H - m
  const stats = options.show.stats ? content.stats : []
  let bottom = foot - (options.show.credit ? 46 * k : 0)
  if (stats.length) {
    const cols = wide ? 2 : 4
    const sw = colW / cols
    const rowsCount = Math.ceil(stats.length / cols)
    const sy = bottom - rowsCount * 118 * k + 30 * k
    stats.forEach(([num, label], i) => {
      const px = m + (i % cols) * sw
      const py = sy + Math.floor(i / cols) * 118 * k
      ctx.fillStyle = c('strong')
      if (i % cols === 0) ctx.fillRect(m, py - 34 * k, colW, 2 * k)
      let z = 54 * k
      ctx.font = `600 ${z}px "Mona Sans"`
      ctx.fontStretch = 'condensed'
      while (ctx.measureText(num).width > sw - 14 * k && z > 18) {
        z -= 2
        ctx.font = `600 ${z}px "Mona Sans"`
      }
      type(num, px, py + 24 * k, z, 'text', 'Mona Sans', 600, 'left', 'condensed')
      type(label, px, py + 58 * k, (wide ? 21 : 22) * k, 'muted')
    })
    if (!wide) bottom = sy - 74 * k
  } else if (!wide) {
    bottom -= 30 * k
  }

  if (options.show.credit) {
    type('made with noxyn', wide ? W - m : m, foot, 23 * k, 'faint', 'Mona Sans', 400, wide ? 'right' : 'left')
  }

  // pictures
  const parts = content.parts
  const vx = wide ? W * 0.36 + m * 2 : m
  const vw = W - m - vx
  const vy = wide ? m + 90 * k : y + 26 * k
  const vh = Math.max(40, (wide ? foot - 60 * k : bottom) - vy)
  const four = parts.length === 4
  const rows: PosterPart[][] = four
    ? wide || options.size === 'square' || options.size === 'post'
      ? [parts.slice(0, 2), parts.slice(2)]
      : [[parts[0]], [parts[1]], parts.slice(2)]
    : parts.map((p) => [p])
  const gap = 48 * k
  const lab = parts.length > 1 ? 46 * k : 0
  const cell = (r: PosterPart[]) => (vw - gap * (r.length - 1)) / r.length
  const ideal = rows.map((r) => Math.max(...r.map((p) => cell(r) / PART_META[p].aspect)))
  const room = vh - gap * (rows.length - 1) - lab * rows.length
  const fit = parts.length === 1 ? room / ideal[0] : Math.min(1.25, room / ideal.reduce((a, b) => a + b, 0))

  let oy = vy
  for (let n = 0; n < rows.length; n++) {
    const r = rows[n]
    const cw = cell(r)
    const ih = ideal[n] * fit
    for (let q = 0; q < r.length; q++) {
      const p = r[q]
      const cx = vx + q * (cw + gap)
      const h =
        p === 'belt' || p === 'map'
          ? Math.min(ih, cw / PART_META[p].aspect)
          : p === 'city'
            ? Math.min(ih, cw * 0.72)
            : ih
      if (lab) {
        const lw = type(PART_META[p].name, cx, oy + 24 * k, 32 * k, 'text', 'Hubot Sans', 500)
        const note = content.partNotes[p]
        ctx.font = `400 ${23 * k}px "Mona Sans"`
        ctx.fontStretch = 'normal'
        if (lw + ctx.measureText(note).width + 24 * k < cw) {
          type(note, cx + cw, oy + 24 * k, 23 * k, 'muted', 'Mona Sans', 400, 'right')
        }
      }
      const rackCols = h > cw * 0.75 ? 2 : 3
      const svg = renderPosterSvg(p, options.theme, viz, cw, h, rackCols)
      const img = await loadSvgImage(svg)
      ctx.drawImage(img, cx, oy + lab, cw, h)
    }
    oy += ih + lab + gap
  }
}

export function blobOf(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), type, quality)
  })
}

/** The smallest valid PDF: one page holding one JPEG image. */
export function buildPdfBytes(jpeg: Uint8Array, width: number, height: number): Uint8Array {
  const pw = width > height ? 842 : 595.28
  const ph = +((pw * height) / width).toFixed(2)
  const enc = new TextEncoder()
  const parts: Uint8Array[] = []
  const off: number[] = []
  let len = 0

  const put = (d: string | Uint8Array) => {
    const b = typeof d === 'string' ? enc.encode(d) : d
    parts.push(b)
    len += b.length
  }
  const obj = (n: number, d: string) => {
    off[n] = len
    put(`${n} 0 obj\n${d}\nendobj\n`)
  }

  put('%PDF-1.4\n')
  obj(1, '<</Type/Catalog/Pages 2 0 R>>')
  obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>')
  obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pw} ${ph}]/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>`)
  const stream = `q ${pw} 0 0 ${ph} 0 0 cm /I Do Q`
  obj(4, `<</Length ${stream.length}>>\nstream\n${stream}\nendstream`)

  off[5] = len
  put(
    `5 0 obj\n<</Type/XObject/Subtype/Image/Width ${width}/Height ${height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>\nstream\n`,
  )
  put(jpeg)
  put('\nendstream\nendobj\n')

  const xr = len
  const xrefRows = [1, 2, 3, 4, 5].map((i) => `${String(off[i]).padStart(10, '0')} 00000 n \n`).join('')
  put(`xref\n0 6\n0000000000 65535 f \n${xrefRows}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`)

  const out = new Uint8Array(len)
  let pos = 0
  for (const p of parts) {
    out.set(p, pos)
    pos += p.length
  }
  return out
}

export async function pdfOf(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await blobOf(canvas, 'image/jpeg', 0.95)
  const jpeg = new Uint8Array(await blob.arrayBuffer())
  const bytes = buildPdfBytes(jpeg, canvas.width, canvas.height)
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' })
}

export function saveAs(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}
