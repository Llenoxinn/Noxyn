import { useState } from 'react'
import type { CSSProperties } from 'react'
import { useToast } from '../components/ui'
import { Sound } from '../lib/sound'
import { NAV } from '../shell/nav'
import { Beads } from '../nx/Beads'
import { Button, UndoButton } from '../nx/Button'
import { Chip } from '../nx/Chip'
import { Field } from '../nx/Field'
import { SoundIcon, TabIcon } from '../nx/icons'
import { CourseMark, Mark } from '../nx/Mark'
import { Checkbox, Segmented } from '../nx/Segmented'
import { Slip } from '../nx/Slip'
import { TagWord } from '../nx/Tag'
import { DoneRow, TaskRow } from '../nx/TaskRow'
import type { RowTask } from '../nx/TaskRow'
import { Toggle } from '../nx/Toggle'
import { Box } from './Box'

/** The control boxes of the prototype's #system page, with its sample words (this is the design system page only). */

function Var({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="var">
      <small>{label}</small>
      {children}
    </div>
  )
}

const tap = () => Sound.play('tap')
const nothing = () => {}

const CHIPS: [string, number][] = [['All', 14], ['Cards', 9], ['Trace', 3], ['Code', 2]]
const COURSE_CHIPS: [string, string][] = [['cmsc141', 'CMSC 141'], ['cmsc127', 'CMSC 127'], ['arts1', 'ARTS 1']]

// The prototype's clock: Mon 8 Mar, 13:10 in Manila.
const NOW = new Date('2027-03-08T13:10:00+08:00')
const row = (id: number, title: string, courseCode: string, kind: string, dueAt: string, completedAt: string | null = null): RowTask => ({ id, title, courseCode, kind, dueAt, completedAt })
const LATE = row(91, 'DFA problem set 4', 'CMSC 141', 'problem set', '2027-03-06T23:00:00+08:00')
const SOON = row(92, 'ER diagram for library schema', 'CMSC 127', 'project', '2027-03-08T14:00:00+08:00')
const DONE = row(93, 'Submit Lab 4 report', 'CMSC 133', 'lab', '2027-03-08T10:00:00+08:00', '2027-03-08T10:41:00+08:00')

const MOTION = [['Press', '140 ms', 'out'], ['Bead, handle, ink tab', '220 ms', 'out'], ['Page change', '220 ms', 'out'], ['Slip prints', '260 ms', 'out'], ['Card turns', '500 ms', 'out'], ['Fuse', '5 s', 'linear']]

export function SystemControls() {
  const { toast } = useToast()
  const [toggles, setToggles] = useState({ sounds: true, bell: false, sync: false })
  const [change, setChange] = useState('b')
  const [status, setStatus] = useState(2)
  const [pressed, setPressed] = useState<Record<string, boolean>>({ All: true, 'CMSC 127': true })
  const [undoPressed, setUndoPressed] = useState<boolean>()
  const [open, setOpen] = useState<number | null>(SOON.id)

  const press = (key: string) => () => {
    setPressed((p) => ({ ...p, [key]: !p[key] }))
    tap()
  }
  const flip = (key: keyof typeof toggles) => (on: boolean) => {
    setToggles((t) => ({ ...t, [key]: on }))
    tap()
  }
  const taskRow = (task: RowTask) => (
    <TaskRow task={task} now={NOW} open={open === task.id} onMore={(o) => setOpen(o ? task.id : null)} onDone={nothing} onFocus={nothing} onLater={nothing} onEdit={nothing} onDelete={nothing} />
  )

  return (
    <>
      <Box id="Nav item" title="nav" note="words on a computer, icons on a phone">
        <div className="vars">
          <Var label="computer">
            <div className="navd">
              <a>Today</a>
              <a className="hov">Tasks</a>
              <a aria-current="page">Calendar</a>
              <a>
                Study <em>14</em>
              </a>
            </div>
          </Var>
          <Var label="phone">
            <div className="navp">
              {NAV.map(({ id, label }) => (
                <a key={id} aria-current={id === 'calendar' ? 'page' : undefined}>
                  <TabIcon id={id} on={id === 'calendar'} day={8} />
                  <span>{label}</span>
                </a>
              ))}
            </div>
          </Var>
          <Var label="phone icons, resting and here">
            <div className="icog">
              {[false, true].flatMap((on) => NAV.map(({ id }) => <TabIcon key={`${id}-${on}`} id={id} on={on} day={8} />))}
            </div>
          </Var>
        </div>
      </Box>
      <Box id="Button" title="button" note="one filled button per view">
        <div className="vars">
          <div className="acts">
            <Button variant="pri">Add task</Button>
            <Button variant="ink">Focus</Button>
            <Button variant="sec">Cancel</Button>
            <Button variant="pri" disabled>
              Saving
            </Button>
          </div>
          <div className="acts">
            <Button variant="pri" size="sm">
              Check in
            </Button>
            <Button variant="sec" size="sm">
              Open
            </Button>
            <Button variant="sec" sub="box 1, back today">
              Again
            </Button>
          </div>
          <Var label="undo is always a button">
            <div className="acts">
              <UndoButton
                aria-pressed={undoPressed}
                onClick={() => {
                  setUndoPressed((p) => !p)
                  tap()
                }}
              />
              {/* A still picture of the burning button; the working one is FuseButton. */}
              <button type="button" className="btn armed demo-fuse">
                Done <b>Undo</b>
                <i className="fuse" style={{ width: '62%' }}>
                  <u />
                </i>
              </button>
            </div>
          </Var>
        </div>
      </Box>
      <Box id="Field" title="field" note="the line under it does the talking">
        <div className="vars two">
          <Field label="Title" placeholder="What needs doing?" />
          <Field label="Title" defaultValue="MATH 10 problem" status="focus" max={80} />
          <Field label="Semester name" defaultValue="2nd Semester, AY 2026-27" status="ok" />
          <Field label="Ends" defaultValue="31 Feb 2027" status="bad" message="February stops at 28 this year." />
          <Field label="Name on posters" hint="optional" placeholder="Leave empty to stay anonymous" />
          <Field label="Google account" defaultValue="Not connected" status="off" disabled />
        </div>
      </Box>
      <Box id="Toggle" title="toggle" note="the tick lives in the handle">
        <div className="vars">
          <Toggle label="Sounds" sub="Small clicks and chimes" checked={toggles.sounds} onChange={flip('sounds')} />
          <Toggle label="Focus bell" sub="Three notes when a block ends" checked={toggles.bell} onChange={flip('bell')} />
          <Toggle label="Classroom sync" sub="Connect Google first" checked={toggles.sync} onChange={flip('sync')} disabled />
        </div>
      </Box>
      <Box id="Radio" title="radio" note="one bead, it slides to the answer you pick">
        <div className="vars">
          <Beads
            label="Change"
            value={change}
            onChange={(v) => {
              setChange(v)
              tap()
            }}
            options={[
              { value: 'a', label: 'Only this one', sub: 'Tue 9 Mar' },
              { value: 'b', label: 'This one and later', sub: '24 tasks' },
              { value: 'c', label: 'All of them', sub: '25 tasks' },
            ]}
          />
          <Beads
            across
            label="Status"
            value={status}
            onChange={(v) => {
              setStatus(v)
              tap()
            }}
            options={['Open', 'Planned', 'On the way', 'Earned'].map((label, value) => ({ value, label }))}
          />
        </div>
      </Box>
      <Box id="Chip" title="chip" note="an index tab, not a pill">
        <div className="vars">
          <div className="chips flat">
            {CHIPS.map(([label, n]) => (
              <Chip key={label} pressed={!!pressed[label]} count={n} onClick={press(label)}>
                {label}
              </Chip>
            ))}
          </div>
          <div className="chips flat">
            {COURSE_CHIPS.map(([id, code]) => (
              <Chip key={id} course={id} pressed={!!pressed[code]} mark={<CourseMark code={code} size={14} color="currentColor" />} onClick={press(code)}>
                {code}
              </Chip>
            ))}
          </div>
        </div>
      </Box>
      <Box id="Tag" title="tag" note="plain words. Only late gets a flag">
        <div className="acts tagrow">
          <TagWord kind="late" text="2 days late" />
          <TagWord kind="soon" text="14:00" />
          <TagWord kind="time" text="Tue 9, 10:00" />
          <TagWord kind="done" text="done" />
        </div>
        <div className="acts" style={{ marginTop: 20 }}>
          <Segmented label="View" value="week" onChange={nothing} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
          <Checkbox checked aria-label="ticked" />
          <Checkbox checked={false} aria-label="empty" />
          <kbd>Ctrl K</kbd>
        </div>
      </Box>
      <Box id="Sound" title="sound" note="bars up when it is on, flat when it is off">
        <div className="acts sndrow">
          <span>
            <SoundIcon on />
            <small>on</small>
          </span>
          <span>
            <SoundIcon on={false} />
            <small>off</small>
          </span>
        </div>
      </Box>
      <Box id="Slip" title="slip" note="prints out from under the bar, replaces the toast" full>
        <div className="vars two slips">
          <div className="slipd">
            <Slip title="Lab 4 report is in" sub="CMSC 133, 10:41" />
          </div>
          <div className="slipd">
            <Slip title="Moved to Tue 9" sub="ER diagram for library schema" mark={<Mark id="cmsc127" />} action="Undo" />
            <i className="fuse" style={{ width: '58%' } as CSSProperties}>
              <u />
            </i>
          </div>
          <div className="slipd">
            <Slip bad title="That did not save" sub="Your text is still on the page." action="Try again" />
          </div>
          <div className="acts">
            <Button variant="sec" size="sm" onClick={() => toast({ message: 'Lab 4 report is in', sub: 'CMSC 133, 10:41' })}>
              Print one
            </Button>
            <Button variant="sec" size="sm" onClick={() => toast({ message: 'Moved to Tue 9', sub: 'ER diagram for library schema', mark: <Mark id="cmsc127" />, action: { label: 'Undo', onClick: nothing } })}>
              With undo
            </Button>
            <Button variant="sec" size="sm" onClick={() => toast({ message: 'That did not save', tone: 'danger', sub: 'Your text is still on the page.', action: { label: 'Try again', onClick: nothing } })}>
              When it fails
            </Button>
          </div>
        </div>
      </Box>
      <Box id="Task row" title="task-row" note="actions open inside the row, no floating menu">
        <ul className="tasks">
          {taskRow(LATE)}
          {taskRow(SOON)}
          <DoneRow task={DONE} onUndo={nothing} />
        </ul>
      </Box>
      <Box id="Motion" title="motion" note="nothing longer than half a second, all of it off with reduced motion">
        <table className="mot">
          <tbody>
            <tr>
              <th>What</th>
              <th>How long</th>
              <th>Curve</th>
            </tr>
            {MOTION.map((r) => (
              <tr key={r[0]}>
                {r.map((x, i) => (
                  <td key={i}>{x}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mut">out is cubic-bezier(.23, 1, .32, 1)</p>
      </Box>
      <Box id="Space and corners" title="space" note="steps of 4. Corners 4, 6, 10" full>
        <div className="spc">
          {[4, 8, 12, 16, 24, 34, 48].map((n) => (
            <div key={n}>
              <i style={{ width: n, height: n }} />
              <small>{n}</small>
            </div>
          ))}
          {[4, 6, 10].map((n) => (
            <div key={`r${n}`}>
              <u style={{ borderRadius: n }} />
              <small>radius {n}</small>
            </div>
          ))}
        </div>
      </Box>
    </>
  )
}
