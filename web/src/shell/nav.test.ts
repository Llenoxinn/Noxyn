import { describe, expect, it } from 'vitest'
import { routeOf } from './nav'

describe('routeOf', () => {
  it.each([
    ['/', 'today', 'today'],
    ['/tasks', 'tasks', 'tasks'],
    ['/classroom', 'classroom', 'tasks'],
    ['/calendar', 'calendar', 'calendar'],
    ['/notes', 'study', 'study'],
    ['/notes/12', 'study', 'study'],
    ['/files', 'files', 'study'],
    ['/review', 'review', 'study'],
    ['/focus', 'focus', 'study'],
    ['/dojo', 'dojo', 'dojo'],
    ['/dojo/career', 'career', 'dojo'],
    ['/courses/CMSC%20141', 'course', 'today'],
  ])('%s is the route %s under %s', (path, route, place) => {
    expect(routeOf(path)).toEqual({ route, place })
  })

  it('belongs to no word in the bar for settings, apps and tools', () => {
    expect(routeOf('/settings').place).toBeUndefined()
    expect(routeOf('/apps').place).toBeUndefined()
    expect(routeOf('/tools/dfa').place).toBeUndefined()
  })
})
