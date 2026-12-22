/** The prototype's time wheel: drag, scroll, flick, arrow keys or type the digits. It draws into an empty element. */
import { calm } from '../lib/calm'
import { Sound } from '../lib/sound'

const ROW = 38
const pad = (n: number) => String(n).padStart(2, '0')
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b))
const mod = (n: number, count: number) => ((n % count) + count) % count

/** The position nearest to `from` that shows entry `n`: the wheel takes the short way round. */
export const nearest = (from: number, n: number, count: number) => from + ((n - mod(from, count) + count * 1.5) % count) - count / 2

/** "HH:mm" as hours and minutes, rounded to the nearest step: 14:58 is 15:00, 23:58 is 00:00. */
export function parseTime(value: string, step: number): [number, number] {
  const [h, m] = value.split(':').map(Number)
  const total = (((Math.round((h * 60 + m) / step) * step) % 1440) + 1440) % 1440
  return [Math.floor(total / 60), total % 60]
}

export const formatTime = (h: number, m: number) => `${pad(h)}:${pad(m)}`

function column(el: HTMLElement, count: number, start: number, mul: number, set: (v: number) => void) {
  let pos = start / mul
  let target = pos
  let raf = 0
  let vel = 0
  let last = Math.round(pos)
  let typed = ''
  let typedAt = 0

  const draw = () => {
    const c = Math.round(pos)
    el.innerHTML = [-3, -2, -1, 0, 1, 2, 3]
      .map((o) => {
        const s = c + o
        const d = s - pos
        const a = Math.min(1, Math.abs(d) / 3)
        return `<span style="transform:translateY(${d * ROW * (1 - a * 0.16)}px) rotateX(${-d * 19}deg) scale(${1 - a * 0.24});opacity:${Math.max(0, 1 - a * 0.45)}">${pad(mod(s, count) * mul)}</span>`
      })
      .join('')
    el.setAttribute('aria-valuenow', String(mod(c, count) * mul))
    el.setAttribute('aria-valuemin', '0')
    el.setAttribute('aria-valuemax', String((count - 1) * mul))
    el.setAttribute('aria-valuetext', pad(mod(c, count) * mul))
    if (c !== last) {
      last = c
      Sound.play('tick')
    }
  }
  const spring = () => {
    cancelAnimationFrame(raf)
    if (calm()) {
      pos = target
      vel = 0
      return draw()
    }
    let t0 = performance.now()
    const run = (t: number) => {
      const dt = Math.min(0.032, (t - t0) / 1000)
      t0 = t
      vel += ((target - pos) * 210 - vel * 24) * dt
      pos += vel * dt
      if (Math.abs(target - pos) < 0.002 && Math.abs(vel) < 0.02) {
        pos = target
        vel = 0
        draw()
        return
      }
      draw()
      raf = requestAnimationFrame(run)
    }
    raf = requestAnimationFrame(run)
  }
  const go = (n: number) => {
    target = Math.round(n)
    set(mod(target, count) * mul)
    spring()
  }

  let d: { y: number; from: number; ly: number; lt: number; v: number } | null = null
  let acc = 0
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId)
    cancelAnimationFrame(raf)
    d = { y: e.clientY, from: pos, ly: e.clientY, lt: e.timeStamp, v: 0 }
  }
  el.onpointermove = (e) => {
    if (!d) return
    const dt = Math.max(8, e.timeStamp - d.lt)
    d.v = d.v * 0.5 + ((((d.ly - e.clientY) / ROW) * 1000) / dt) * 0.5
    d.ly = e.clientY
    d.lt = e.timeStamp
    pos = d.from + (d.y - e.clientY) / ROW
    draw()
  }
  el.onpointerup = (e) => {
    if (!d) return
    if (Math.abs(d.y - e.clientY) > 4) {
      vel = d.v
      go(pos + clamp(e.timeStamp - d.lt > 85 ? 0 : d.v * 0.15, -7, 7))
    } else {
      const r = el.getBoundingClientRect()
      go(pos + Math.round((e.clientY - r.top - r.height / 2) / ROW))
    }
    d = null
  }
  el.onpointercancel = () => {
    d = null
    go(pos)
  }
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      acc += e.deltaY
      if (Math.abs(acc) > 24) {
        go(target + Math.sign(acc))
        acc = 0
      }
    },
    { passive: false },
  )
  el.onkeydown = (e) => {
    const k = ({ ArrowDown: 1, ArrowUp: -1, PageDown: 3, PageUp: -3 } as Record<string, number>)[e.key]
    if (k) {
      e.preventDefault()
      go(target + k)
    } else if (/^\d$/.test(e.key)) {
      // Two digits typed close together make one number.
      typed = e.timeStamp - typedAt < 900 ? (typed + e.key).slice(-2) : e.key
      typedAt = e.timeStamp
      const n = Math.round(Number(typed) / mul)
      if (n < count) go(nearest(target, n, count))
    }
  }
  draw()
  return {
    show(v: number) {
      target = nearest(target, v / mul, count)
      spring()
    },
    stop: () => cancelAnimationFrame(raf),
  }
}

export function timeWheel(root: HTMLElement, value: string, onChange: (value: string) => void, step = 5) {
  let [h, m] = parseTime(value, step)
  root.setAttribute('role', 'group')
  root.setAttribute('aria-label', 'Time')
  root.innerHTML = '<div class="wheel-band"></div><div class="wheel-col" tabindex="0" role="spinbutton" aria-label="Hour"></div><b>:</b><div class="wheel-col" tabindex="0" role="spinbutton" aria-label="Minute"></div>'
  const cols = root.querySelectorAll<HTMLElement>('.wheel-col')
  const emit = () => onChange(formatTime(h, m))
  const hours = column(cols[0], 24, h, 1, (v) => {
    h = v
    emit()
  })
  const minutes = column(cols[1], 60 / step, m, step, (v) => {
    m = v
    emit()
  })
  return {
    set(v: string) {
      if (v === formatTime(h, m)) return
      ;[h, m] = v.split(':').map(Number)
      hours.show(h)
      minutes.show(m)
    },
    stop() {
      hours.stop()
      minutes.stop()
      root.innerHTML = ''
    },
  }
}
