interface AudioWindow {
  AudioContext?: typeof AudioContext
  webkitAudioContext?: typeof AudioContext
}

/** A short two-tone beep from the Web Audio API (no audio files). Silent when unsupported or blocked. */
export function beep() {
  try {
    const w = window as unknown as AudioWindow
    const Ctx = w.AudioContext ?? w.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const gain = ctx.createGain()
    gain.connect(ctx.destination)
    const t = ctx.currentTime
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.2, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
    for (const [i, freq] of [660, 880].entries()) {
      const osc = ctx.createOscillator()
      osc.frequency.value = freq
      osc.connect(gain)
      osc.start(t + i * 0.25)
      osc.stop(t + i * 0.25 + 0.22)
    }
    setTimeout(() => void ctx.close(), 1000)
  } catch {
    // no sound is fine
  }
}
