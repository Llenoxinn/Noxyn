import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Beads } from './Beads'
import { Button } from './Button'
import { Chip } from './Chip'
import { Field } from './Field'
import { Checkbox } from './Segmented'
import { Tag } from './Tag'
import { Toggle } from './Toggle'

describe('Toggle', () => {
  it('is a switch that reports the other state', () => {
    const onChange = vi.fn()
    render(<Toggle label="Sounds" sub="Small clicks and chimes" checked onChange={onChange} />)
    const sw = screen.getByRole('switch', { name: 'Sounds' })
    expect(sw).toHaveAttribute('aria-checked', 'true')
    expect(sw.querySelector('i > svg.tk')).not.toBeNull()
    fireEvent.click(sw)
    expect(onChange).toHaveBeenCalledWith(false)
  })

  it('stays put when disabled', () => {
    const onChange = vi.fn()
    render(<Toggle label="Classroom sync" checked={false} disabled onChange={onChange} />)
    fireEvent.click(screen.getByRole('switch'))
    expect(onChange).not.toHaveBeenCalled()
  })
})

function Radios({ start = 'a' }: { start?: string }) {
  const [v, setV] = useState(start)
  return <Beads label="Change" value={v} onChange={setV} options={[{ value: 'a', label: 'One' }, { value: 'b', label: 'Two' }, { value: 'c', label: 'Three' }]} />
}

describe('Beads', () => {
  const radios = () => screen.getAllByRole('radio')
  const checked = () => radios().findIndex((r) => r.getAttribute('aria-checked') === 'true')
  const at = () => screen.getByRole('radiogroup').style.getPropertyValue('--at')

  it('keeps one tab stop, on the checked answer', () => {
    render(<Radios start="b" />)
    expect(radios().map((r) => r.tabIndex)).toEqual([-1, 0, -1])
    expect(at()).toBe('1')
  })

  it('moves the bead with a click and with the arrow keys, wrapping at both ends', () => {
    render(<Radios />)
    fireEvent.click(radios()[2])
    expect([checked(), at()]).toEqual([2, '2'])
    fireEvent.keyDown(radios()[2], { key: 'ArrowDown' })
    expect(checked()).toBe(0)
    expect(document.activeElement).toBe(radios()[0])
    fireEvent.keyDown(radios()[0], { key: 'ArrowUp' })
    expect(checked()).toBe(2)
    fireEvent.keyDown(radios()[2], { key: 'ArrowLeft' })
    expect(checked()).toBe(1)
    fireEvent.keyDown(radios()[1], { key: 'ArrowRight' })
    expect(checked()).toBe(2)
  })

  it('can still be reached with Tab when nothing is checked', () => {
    render(<Radios start="z" />)
    expect(radios().map((r) => r.tabIndex)).toEqual([0, -1, -1])
  })
})

describe('Field', () => {
  it('counts towards its limit and says what is wrong', () => {
    const { container, rerender } = render(<Field label="Title" max={80} defaultValue="MATH 10 problem" />)
    expect(container.querySelector('.fl small')).toHaveTextContent('15 of 80')
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'abc' } })
    expect(container.querySelector('.fl small')).toHaveTextContent('3 of 80')
    rerender(<Field label="Ends" status="bad" message="February stops at 28 this year." />)
    expect(container.querySelector('label.field.s-bad small.fm')).toHaveTextContent('February stops at 28 this year.')
  })

  it('tells a screen reader when the answer is wrong, and why', () => {
    render(<Field label="Ends" status="bad" message="February stops at 28 this year." />)
    const input = screen.getByRole('textbox', { name: 'Ends' })
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('February stops at 28 this year.')
  })

  it('reads out the hint and what the page adds, then what is wrong', () => {
    render(
      <>
        <Field label="Limit" hint="% of class hours" message="Enter a percentage." aria-describedby="more" />
        <p id="more">Check your syllabus.</p>
      </>,
    )
    expect(screen.getByRole('textbox', { name: 'Limit' })).toHaveAccessibleDescription('% of class hours Check your syllabus. Enter a percentage.')
  })

  it('ticks a good answer', () => {
    const { container } = render(<Field label="Semester name" status="ok" defaultValue="x" />)
    expect(container.querySelector('.fi > svg.tk')).not.toBeNull()
  })
})

describe('Button, Chip, Tag', () => {
  it('writes the prototype classes', () => {
    render(
      <>
        <Button variant="sec" sub="box 1, back today">
          Again
        </Button>
        <Button variant="pri" size="sm">
          Check in
        </Button>
        <Chip pressed course="cmsc127" count={9}>
          Cards
        </Chip>
      </>,
    )
    expect(screen.getByRole('button', { name: /Again/ }).className).toBe('btn sec two')
    expect(screen.getByRole('button', { name: 'Check in' }).className).toBe('btn pri sm')
    const chip = screen.getByRole('button', { name: /Cards/ })
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    expect(chip.getAttribute('style')).toContain('--onc: var(--on-cmsc127)')
  })

  it('gives only late a flag, and soon the hourglass', () => {
    const now = new Date('2027-03-08T13:10:00+08:00')
    const { container } = render(
      <>
        <Tag now={now} task={{ dueAt: '2027-03-06T23:00:00+08:00', completedAt: null }} />
        <Tag now={now} task={{ dueAt: '2027-03-08T14:00:00+08:00', completedAt: null }} />
      </>,
    )
    expect(container.querySelector('.t-late b')).toHaveTextContent('2 days late')
    expect(container.querySelector('.t-late svg')).not.toBeNull()
    expect(container.querySelector('.t-soon svg.glass')).not.toBeNull()
  })
})

describe('Checkbox', () => {
  it('says whether it is ticked', () => {
    const { rerender } = render(<Checkbox checked={false} aria-label="Ready" />)
    expect(screen.getByRole('button', { name: 'Ready' })).toHaveAttribute('aria-pressed', 'false')
    rerender(<Checkbox checked aria-label="Ready" />)
    expect(screen.getByRole('button', { name: 'Ready' })).toHaveAttribute('aria-pressed', 'true')
  })
})
