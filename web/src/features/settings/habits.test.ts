import { afterEach, describe, expect, it } from 'vitest'
import { applyStartPage, readSeries, readStart, saveSeries, saveStart } from './habits'

afterEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('habits', () => {
  it('starts on Today and asks about a series until told otherwise', () => {
    expect([readStart(), readSeries()]).toEqual(['today', 'ask'])
    saveStart('calendar')
    saveSeries('later')
    expect([readStart(), readSeries()]).toEqual(['calendar', 'later'])
  })

  it('opens the chosen page only from the front door', () => {
    saveStart('tasks')
    applyStartPage()
    expect(window.location.pathname).toBe('/tasks')
    window.history.replaceState(null, '', '/notes')
    applyStartPage()
    expect(window.location.pathname).toBe('/notes')
  })

  it('leaves the front door alone for Today', () => {
    applyStartPage()
    expect(window.location.pathname).toBe('/')
  })
})
