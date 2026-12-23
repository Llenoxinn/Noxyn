/** Sounds, ported from the prototype: off until switched on, made in code, no audio files. */

export type SoundName = 'key' | 'space' | 'tick' | 'tap' | 'done' | 'undo' | 'flip' | 'fly' | 'gong' | 'bell' | 'no'
export type SoundKind = 'actions' | 'keys' | 'timer'

// The prototype's store: JSON under an nx- prefix.
function get<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(`nx-${key}`) as string) as T) ?? fallback
  } catch {
    return fallback
  }
}

function set(key: string, value: unknown) {
  try {
    localStorage.setItem(`nx-${key}`, JSON.stringify(value))
  } catch {
    // not saved, still applies for this session
  }
}

const listeners = new Set<() => void>()
let version = 0

/** So the bar's button and the Settings switches stay in step. */
export function subscribeSound(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export const soundVersion = () => version

export const Sound = {
  on: get<boolean>('snd', false),
  kinds: get<Record<SoundKind, boolean>>('sndk', { actions: true, keys: true, timer: true }),
  vol: get<number>('sndv', 60),
  ctx: null as AudioContext | null,

  save() {
    set('snd', this.on)
    set('sndk', this.kinds)
    set('sndv', this.vol)
    version++
    listeners.forEach((listener) => listener())
  },

  play(name: SoundName, kind: SoundKind = 'actions', force = false) {
    if (!force && (!this.on || !this.kinds[kind])) return
    try {
      const x = (this.ctx ||= new AudioContext())
      void x.resume()
      const t = x.currentTime
      const out = x.createGain()
      out.gain.value = (this.vol / 100) ** 1.6
      out.connect(x.destination)

      const tone = (f: number, at: number, len: number, v = 0.2, type: OscillatorType = 'triangle', to = f) => {
        const o = x.createOscillator()
        const g = x.createGain()
        o.type = type
        o.frequency.setValueAtTime(f, t + at)
        o.frequency.exponentialRampToValueAtTime(to, t + at + len)
        g.gain.setValueAtTime(0, t + at)
        g.gain.linearRampToValueAtTime(v, t + at + 0.004)
        g.gain.exponentialRampToValueAtTime(0.0001, t + at + len)
        o.connect(g).connect(out)
        o.start(t + at)
        o.stop(t + at + len + 0.02)
      }
      const noise = (f: number, at: number, len: number, v = 0.3, q = 1.2, to = f) => {
        const b = x.createBuffer(1, x.sampleRate * len, x.sampleRate)
        const d = b.getChannelData(0)
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3
        const s = x.createBufferSource()
        const l = x.createBiquadFilter()
        const g = x.createGain()
        s.buffer = b
        l.type = 'bandpass'
        l.Q.value = q
        l.frequency.setValueAtTime(f, t + at)
        l.frequency.exponentialRampToValueAtTime(to, t + at + len)
        g.gain.value = v
        s.connect(l).connect(g).connect(out)
        s.start(t + at)
      }

      const sounds: Record<SoundName, () => void> = {
        key: () => {
          const p = 0.85 + Math.random() * 0.3
          noise(2600 * p, 0, 0.028, 0.5)
          noise(420 * p, 0.002, 0.045, 0.55)
        },
        space: () => {
          noise(1500, 0, 0.035, 0.5)
          noise(240, 0.002, 0.07, 0.8)
        },
        tick: () => noise(3400, 0, 0.014, 0.4, 3),
        tap: () => noise(900, 0, 0.03, 0.4),
        done: () => {
          tone(523, 0, 0.16)
          tone(784, 0.07, 0.28)
          noise(2200, 0, 0.03, 0.3)
        },
        undo: () => {
          tone(620, 0, 0.12)
          tone(415, 0.07, 0.2)
        },
        flip: () => noise(1100, 0, 0.11, 0.55, 0.8, 3200),
        fly: () => noise(500, 0, 0.5, 0.5, 0.9, 4200),
        gong: () => {
          ;[98, 147, 233, 311].forEach((f, i) => tone(f, 0, 2.2 - i * 0.4, 0.2 / (i + 1), 'sine', f * 0.985))
          noise(300, 0, 0.08, 0.4)
        },
        bell: () => [880, 1320, 1760].forEach((f, i) => tone(f, i * 0.12, 0.9, 0.12, 'sine')),
        no: () => tone(180, 0, 0.12, 0.22, 'square', 150),
      }
      sounds[name]()
    } catch {
      // no audio on this machine
    }
  },
}

/** The keyboard click. It only looks at what sort of key was pressed and never records it. */
export function keyClick(e: Pick<KeyboardEvent, 'key' | 'target' | 'isTrusted'>) {
  const target = e.target as Element | null
  if (e.isTrusted && target?.matches?.('input:not([type=range]),textarea') && (e.key.length === 1 || /Backspace|Enter/.test(e.key))) {
    Sound.play(e.key === ' ' || e.key === 'Enter' ? 'space' : 'key', 'keys')
  }
}

window.addEventListener('keydown', keyClick, true)
