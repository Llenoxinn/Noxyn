import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from './Toast'
import { useSlipHost, useToast } from './toastContext'
import type { ToastOptions } from './toastContext'
import { Sound } from '../../lib/sound'

function Bar({ options }: { options: ToastOptions[] }) {
  const { toast } = useToast()
  const host = useSlipHost()
  return (
    <>
      {options.map((o) => (
        <button key={o.message} onClick={() => toast(o)}>{`print ${o.message}`}</button>
      ))}
      <div id="toast" role="status" ref={host} />
    </>
  )
}

const slip = () => document.getElementById('toast') as HTMLElement
const print = (name: string) => fireEvent.click(screen.getByRole('button', { name: `print ${name}` }))
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const show = (...options: ToastOptions[]) =>
  render(
    <ToastProvider>
      <Bar options={options} />
    </ToastProvider>,
  )

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('slip', () => {
  it('prints into #toast with a tick and a torn edge, for 3.2 seconds', () => {
    show({ message: 'Saved' })
    print('Saved')
    expect(slip()).toHaveClass('on')
    expect(slip().querySelector('.slipin .slipm svg.tk')).not.toBeNull()
    expect(slip().querySelector('svg.torn')).not.toBeNull()
    expect(slip().querySelector('button, .fuse')).toBeNull()
    pass(3199)
    expect(slip()).toHaveClass('on')
    pass(1)
    expect(slip()).not.toHaveClass('on')
    pass(300)
    expect(slip()).toBeEmptyDOMElement()
  })

  it('gives an action six seconds on a fuse, with the Undo arrow', () => {
    const onClick = vi.fn()
    const play = vi.spyOn(Sound, 'play')
    show({ message: 'Deleted', action: { label: 'Undo', onClick } })
    print('Deleted')
    expect(slip().querySelector('.fuse u')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Undo' }).querySelector('svg.bk')).not.toBeNull()
    pass(5999)
    expect(slip()).toHaveClass('on')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(onClick).toHaveBeenCalledOnce()
    expect(play).toHaveBeenCalledWith('undo')
    expect(slip()).not.toHaveClass('on')
    expect(slip().querySelector('.fuse')).toBeNull()
  })

  it('keeps one slip: a new one replaces the old, and marks danger', () => {
    show({ message: 'First', action: { label: 'Retry', onClick: () => {} } }, { message: 'That did not save', tone: 'danger' })
    print('First')
    print('That did not save')
    expect(slip().querySelectorAll('.slipin')).toHaveLength(1)
    expect(slip().querySelector('.slipin.bad .slipm b')).toHaveTextContent('!')
    expect(slip()).not.toHaveTextContent('First')
    expect(slip().querySelector('.fuse')).toBeNull()
    expect(slip()).toHaveClass('on')
  })

  it('reads a red slip out at once, as an alert', () => {
    show({ message: 'That did not save', tone: 'danger' }, { message: 'Saved' })
    print('That did not save')
    expect(screen.getByRole('alert')).toHaveTextContent('That did not save')
    print('Saved')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  // Found by a Files test: React may run the timer before it has cancelled it.
  it('is not wiped by a timer left over from before it was printed', () => {
    const timers = vi.spyOn(window, 'setTimeout')
    show({ message: 'Saved' })
    const leftOver = timers.mock.calls.filter(([, ms]) => ms === 300).map(([run]) => run as () => void)
    print('Saved')
    act(() => leftOver.forEach((run) => run()))
    expect(slip()).toHaveTextContent('Saved')
  })

  it('keeps the keyboard on the page when Undo takes the slip away', () => {
    const main = document.createElement('main')
    main.id = 'main'
    main.tabIndex = -1
    document.body.append(main)
    show({ message: 'Moved', action: { label: 'Undo', onClick: () => {} } })
    print('Moved')
    const undo = screen.getByRole('button', { name: 'Undo' })
    undo.focus()
    fireEvent.click(undo)
    expect(main).toHaveFocus()
    main.remove()
  })
})
