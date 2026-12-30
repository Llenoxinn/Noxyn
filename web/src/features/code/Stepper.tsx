/** Step through an x86 trace: a slider, and the registers and zero flag after that step. */
import { Sound } from '../../lib/sound'
import type { Step } from './x86'

export function Stepper({ steps, at, onStep, out }: { steps: Step[]; at: number; onStep: (n: number) => void; out?: string }) {
  // EAX and ECX, and the register the question asks for when it is another one.
  const shown = out && !['eax', 'ecx'].includes(out) ? ['eax', 'ecx', out] : ['eax', 'ecx']
  const now = steps[at]
  const before = steps[at - 1]
  const go = (n: number) => {
    onStep(Math.max(0, Math.min(n, steps.length - 1)))
    Sound.play('tick')
  }
  return (
    <div>
      <div className="stepb">
        <button type="button" className="ib2" aria-label="Step back" onClick={() => go(at - 1)}>
          <svg className="lu" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
        <input type="range" min={0} max={steps.length - 1} value={at} aria-label="Step" onChange={(e) => go(+e.target.value)} />
        <button type="button" className="ib2" aria-label="Step forward" onClick={() => go(at + 1)}>
          <svg className="lu" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
        <span>
          step {at + 1} of {steps.length}
        </span>
      </div>
      <dl>
        {shown.map((k) => (
          <div key={k} className={before && before.regs[k] !== now.regs[k] ? 'ch' : ''}>
            <dt>{k.toUpperCase()}</dt>
            <dd>{now.regs[k]}</dd>
          </div>
        ))}
        <div className={before && before.z !== now.z ? 'ch' : ''}>
          <dt>ZF</dt>
          <dd>{+now.z}</dd>
        </div>
      </dl>
    </div>
  )
}
