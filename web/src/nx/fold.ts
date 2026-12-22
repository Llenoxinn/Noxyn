/** The prototype's foldButton(): the save button folds into a paper plane, then lands as a tick. */
import { calm } from '../lib/calm'
import { Sound } from '../lib/sound'

// The sheet's outline and its crease, flat and then folded.
export const FOLDS = [
  ['M4 12 Q2 11 4 10.4 L26 3.8 Q29 3 28 6 L21 28 Q20.4 30 19.3 28 L14 18 Q13.8 17.5 13.2 17.2 Z', 'M4 9 Q2 7 5 7.4 L29 11 Q31 11.4 29 13 L9 27 Q7 28 8 26 L11 16 Q11.2 15.4 10.5 15 Z'],
  ['M14 18 L27.5 4.5', 'M11 15.5 L29 12'],
]

// The prototype's curves: the sheet bends in and out, and the plane speeds up as it is thrown. Its 560 ms flight is
// cut to 500 ms, the app's limit.
const BEND_EASE = 'ease-in-out'
const FLY_EASE = 'ease-in'
const BEND_MS = 420
const FLY_MS = 500

export function foldButton(btn: HTMLButtonElement, label: () => string, run: () => unknown, doneLabel: string) {
  let busy = false
  let dead = false
  const timers: number[] = []
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms))
  const face = () => {
    btn.innerHTML = `<svg class="plane" viewBox="0 0 32 32" aria-hidden="true"><path d="${FOLDS[0][0]}"/><path d="${FOLDS[1][0]}"/></svg><span></span>`
    btn.querySelector('span')!.textContent = label()
  }
  btn.classList.add('fold')
  face()

  btn.onclick = async () => {
    if (busy) return
    busy = true
    btn.setAttribute('aria-busy', 'true')
    btn.style.width = `${btn.offsetWidth}px`
    void btn.offsetWidth
    btn.classList.add('pending')
    const plane = btn.querySelector<SVGElement>('.plane')!
    const moves = !calm() && typeof plane.animate === 'function'
    if (moves) plane.animate([{ transform: 'none' }, { transform: 'perspective(160px) rotate(-16deg) rotateX(58deg) scale(.86)' }, { transform: 'none' }], { duration: BEND_MS, easing: BEND_EASE })
    later(200, () => plane.querySelectorAll('path').forEach((p, i) => p.setAttribute('d', FOLDS[i][1])))

    let ok = true
    try {
      await Promise.all([run(), new Promise((r) => later(460, () => r(null)))])
    } catch (e) {
      ok = false
      console.error(e)
    }
    if (dead) return
    if (ok) {
      Sound.play('fly')
      if (moves) {
        await plane.animate(
          [
            { transform: 'none', opacity: 1 },
            { transform: 'translate(-7px,2px) rotate(6deg)', opacity: 1, offset: 0.2 },
            { transform: 'translate(40px,-34px) rotate(-23deg)', opacity: 0.9, offset: 0.72 },
            { transform: 'translate(96px,-110px) rotate(-43deg) scale(.55)', opacity: 0 },
          ],
          { duration: FLY_MS, easing: FLY_EASE },
        ).finished
      }
    } else Sound.play('no')

    btn.classList.remove('pending')
    btn.innerHTML = ok
      ? '<svg class="plane tickd" viewBox="0 0 32 32" aria-hidden="true"><path pathLength="1" d="M5.5 16 L12.5 23 L26.5 9"/></svg><span role="status"></span>'
      : '<span role="status"></span>'
    btn.querySelector('[role=status]')!.textContent = ok ? doneLabel : "That didn't save. Try again"
    later(ok ? 1700 : 2600, () => {
      face()
      btn.style.width = ''
      btn.removeAttribute('aria-busy')
      busy = false
    })
  }

  return {
    /** The label changed: redraw, unless a save is on screen. */
    relabel() {
      if (!busy) face()
    },
    stop() {
      dead = true
      timers.forEach(window.clearTimeout)
      btn.onclick = null
      btn.classList.remove('pending')
      btn.removeAttribute('aria-busy')
      btn.style.width = ''
    },
  }
}
