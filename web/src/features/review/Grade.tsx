/** Again or Got it, saying which box the card goes to and when it comes back. */
import { Button } from '../../nx/Button'
import { GAPS } from './leitner'

export function Grade({ box, onGrade }: { box: number; onGrade: (good: boolean) => void }) {
  const next = Math.min(box + 1, GAPS.length)
  return (
    <div className="acts grade">
      <Button variant="sec" sub="box 1, back today" onClick={() => onGrade(false)}>
        Again
      </Button>
      <Button variant="pri" sub={`box ${next}, back in ${GAPS[next - 1]} days`} onClick={() => onGrade(true)}>
        Got it
      </Button>
    </div>
  )
}
