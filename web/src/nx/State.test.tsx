import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { State, STATE_KINDS } from './State'

const show = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('State', () => {
  it('has the prototype’s twenty-two states and the two of the daily tools', () => {
    expect(STATE_KINDS).toHaveLength(24)
  })

  it('fills real values into the prototype’s sentences', () => {
    show(<State kind="clear" next="Lab 5" when="Tue 10:00" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Nothing due. Suspicious.' })).toBeInTheDocument()
    expect(screen.getByText('Next up is Lab 5, Tue 10:00. Start it now and tomorrow is free too.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start Lab 5' })).toHaveAttribute('href', '/focus')
  })

  it.each([
    [<State key="s" kind="search" query="pumpng" />, 'No sign of “pumpng”.'],
    [<State key="r" kind="review" cards={14} minutes={9} missed={1} tomorrow={9} />, '14 cards in 9 minutes, one missed. The next 9 come tomorrow.'],
    [<State key="o" kind="review" cards={1} minutes={1} missed={0} tomorrow={1} />, '1 card in 1 minute, none missed. The next 1 comes tomorrow.'],
    [<State key="g" kind="google" time="13:02" />, 'You are looking at what came in at 13:02. Your own tasks are not affected.'],
    [<State key="m" kind="moved" file="Module 8" />, 'Module 8 is not where you left it. Point to it again, or take it off the shelf.'],
    [<State key="h" kind="shelf" course="PE 2" />, 'PE 2 came without paperwork.'],
    [<State key="f" kind="first" courses={7} />, 'Seven courses. Zero excuses.'],
    [<State key="w" kind="weekend" day="Sunday" />, 'Sunday. Nothing. Keep it that way.'],
    [<State key="d" kind="dojo" count={3} />, 'All three done. The next set opens at midnight.'],
  ])('writes %#', (ui, words) => {
    show(ui)
    expect(screen.getByText(words)).toBeInTheDocument()
  })

  it('runs the action of the button that was pressed, filled button first', () => {
    const first = vi.fn()
    const second = vi.fn()
    show(<State kind="save" on={[first, second]} />)
    const again = screen.getByRole('button', { name: 'Save again' })
    expect(again).toHaveClass('btn', 'pri')
    fireEvent.click(screen.getByRole('button', { name: 'Copy my text' }))
    expect(second).toHaveBeenCalledOnce()
    expect(first).not.toHaveBeenCalled()
  })

  it('says only what is true when nothing was reviewed', () => {
    const { container, unmount } = show(<State kind="review" cards={0} minutes={0} missed={0} tomorrow={9} />)
    expect(container.querySelector('p')).toHaveTextContent(/^The next 9 come tomorrow\.$/)
    unmount()
    const none = show(<State kind="review" cards={0} minutes={0} missed={0} tomorrow={0} />)
    expect(screen.getByRole('heading', { name: 'Brain full. Go eat.' })).toBeInTheDocument()
    expect(none.container.querySelector('p')).toBeNull()
  })

  it('draws ten rows of art and, when small, names the state', () => {
    const { container } = show(<State kind={404} small />)
    expect(container.querySelector('section')).toHaveClass('state', 'small')
    expect(container.querySelector('.art.art-lost > svg')).toHaveAttribute('viewBox', '0 0 28 10')
    expect(container.querySelectorAll('.art g')).toHaveLength(10)
    expect(screen.getByText('404')).toHaveClass('lab')
  })
})
