import { useSyncExternalStore } from 'react'
import { Sound, soundVersion, subscribeSound } from '../../lib/sound'
import type { SoundKind } from '../../lib/sound'
import { Button } from '../../nx/Button'
import { Field } from '../../nx/Field'
import { Toggle } from '../../nx/Toggle'

const KINDS: [SoundKind, string, string][] = [
  ['actions', 'Actions', 'Finishing a task, turning a card, moving the wheel.'],
  ['keys', 'Keyboard', 'A soft key click while you type. Never records what you type.'],
  ['timer', 'Focus bell', 'Three notes when a block ends.'],
]

/** Every change is saved at once. The key click itself lives in lib/sound.ts. */
export function SoundSection() {
  useSyncExternalStore(subscribeSound, soundVersion)

  function master(on: boolean) {
    Sound.on = on
    Sound.save()
    Sound.play('done')
  }
  function kind(k: SoundKind, on: boolean) {
    Sound.kinds = { ...Sound.kinds, [k]: on }
    Sound.save()
    Sound.play('tap')
  }
  function volume(v: number) {
    Sound.vol = v
    Sound.save()
    Sound.play('tick')
  }

  return (
    <>
      <Toggle label="Sounds" sub="Small clicks and chimes. Off until you ask for them." checked={Sound.on} onChange={master} />
      <fieldset disabled={!Sound.on}>
        {KINDS.map(([k, label, sub]) => (
          <Toggle key={k} label={label} sub={sub} checked={Sound.kinds[k]} onChange={(on) => kind(k, on)} />
        ))}
        <label className="set">
          <span>
            <b>Volume</b>
          </span>
          <input type="range" id="vol" min="5" max="100" value={Sound.vol} style={{ ['--v' as string]: `${(Sound.vol - 5) / 0.95}%` }} onChange={(e) => volume(Number(e.target.value))} />
        </label>
        <div className="keys">
          <Field label="Try it" id="trykeys" placeholder="Type here to hear it" />
          <Button variant="sec" onClick={() => Sound.play('done', 'actions', true)}>Done</Button>
          <Button variant="sec" onClick={() => Sound.play('flip', 'actions', true)}>Card</Button>
          <Button variant="sec" onClick={() => Sound.play('gong', 'actions', true)}>Dojo</Button>
        </div>
      </fieldset>
    </>
  )
}
