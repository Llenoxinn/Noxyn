import { useState } from 'react'
import { Sound } from '../../lib/sound'
import { Beads } from '../../nx/Beads'
import { readSeries, readStart, saveSeries, saveStart } from './habits'
import type { SeriesHabit, StartPage } from './habits'

export function HabitsSection() {
  const [start, setStart] = useState(readStart)
  const [series, setSeries] = useState(readSeries)
  return (
    <div className="half">
      <div>
        <p className="fl">
          <b>Open with</b>
        </p>
        <Beads<StartPage>
          label="Open with"
          value={start}
          onChange={(v) => { saveStart(v); setStart(v); Sound.play('tap') }}
          options={[
            { value: 'today', label: 'Today', sub: 'What is due and what is next' },
            { value: 'calendar', label: 'Calendar', sub: 'The whole week' },
            { value: 'tasks', label: 'Tasks', sub: 'The full list' },
          ]}
        />
      </div>
      <div>
        <p className="fl">
          <b>When a repeating task changes</b>
        </p>
        <Beads<SeriesHabit>
          label="When a repeating task changes"
          value={series}
          onChange={(v) => { saveSeries(v); setSeries(v); Sound.play('tap') }}
          options={[
            { value: 'ask', label: 'Ask me each time' },
            { value: 'one', label: 'Change only that one' },
            { value: 'later', label: 'Change that one and later' },
          ]}
        />
      </div>
    </div>
  )
}
