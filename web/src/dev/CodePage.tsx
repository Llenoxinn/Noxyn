/** Development only (/dev/code?n=1): the code view with the prototype's sample questions. */
import { useSearchParams } from 'react-router'
import { CodeQuestion } from '../features/code/CodeQuestion'
import { Chip } from '../nx/Chip'
import { SAMPLES } from './codeSample'

export function CodePage() {
  const [params, setParams] = useSearchParams()
  const n = Math.min(Math.max(0, Number(params.get('n')) || 0), SAMPLES.length - 1)
  const open = (i: number) => setParams({ n: String(i) })
  return (
    <>
      <div className="chips">
        {SAMPLES.map((q, i) => (
          <Chip key={i} pressed={i === n} onClick={() => open(i)}>
            {`${q.kind} ${q.lang}`}
          </Chip>
        ))}
      </div>
      <CodeQuestion key={n} question={SAMPLES[n]} onGrade={() => open((n + 1) % SAMPLES.length)} />
    </>
  )
}
