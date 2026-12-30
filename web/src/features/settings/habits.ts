/** Two small choices, kept in this browser under the prototype's keys. */
export type StartPage = 'today' | 'calendar' | 'tasks'
export type SeriesHabit = 'ask' | 'one' | 'later'

function read<T extends string>(key: string, allowed: readonly T[]): T {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null') as T
    return allowed.includes(value) ? value : allowed[0]
  } catch {
    return allowed[0]
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // not saved, still applies until the page closes
  }
}

export const readStart = () => read<StartPage>('nx-start', ['today', 'calendar', 'tasks'])
export const saveStart = (value: StartPage) => write('nx-start', value)
export const readSeries = () => read<SeriesHabit>('nx-series', ['ask', 'one', 'later'])
export const saveSeries = (value: SeriesHabit) => write('nx-series', value)

/** Call before the router starts: the front door opens on the chosen page. */
export function applyStartPage() {
  const start = readStart()
  const { pathname, search, hash } = window.location
  if (start !== 'today' && pathname === '/' && !search && !hash) window.history.replaceState(null, '', `/${start}`)
}
