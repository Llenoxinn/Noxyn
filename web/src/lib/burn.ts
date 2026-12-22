/**
 * The prototype's fuse: el gets a line whose lit end carries a spark, and onEnd runs when it has burned out.
 * Hover or keyboard focus on el holds it. Returns a function that puts the fuse out.
 */
export function burn(el: HTMLElement, ms: number, onEnd: () => void): () => void {
  const f = document.createElement('i')
  f.className = 'fuse'
  f.innerHTML = '<u></u>'
  el.append(f)

  // No Web Animations (jsdom): the time still runs out.
  if (typeof f.animate !== 'function') {
    const timer = window.setTimeout(() => {
      f.remove()
      onEnd()
    }, ms)
    return () => {
      window.clearTimeout(timer)
      f.remove()
    }
  }

  const a = f.animate([{ width: '100%' }, { width: '0%' }], { duration: ms, easing: 'linear', fill: 'forwards' })
  // The pointer and the keyboard hold it separately: it burns on only when neither is on el.
  const held = { pointer: false, focus: false }
  const hold = (by: keyof typeof held, on: boolean) => () => {
    held[by] = on
    if (held.pointer || held.focus) a.pause()
    else a.play()
  }
  const listeners: [string, () => void][] = [
    ['pointerenter', hold('pointer', true)],
    ['pointerleave', hold('pointer', false)],
    ['focusin', hold('focus', true)],
    ['focusout', hold('focus', false)],
  ]
  for (const [type, fn] of listeners) el.addEventListener(type, fn)
  const stop = () => {
    a.onfinish = null
    a.cancel()
    f.remove()
    for (const [type, fn] of listeners) el.removeEventListener(type, fn)
  }
  a.onfinish = () => {
    stop()
    onEnd()
  }
  return stop
}
