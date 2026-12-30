import { useEffect, useRef } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { CommandsProvider } from '../shell/commands'
import { useCommandList } from '../shell/commandsRegistry'
import { APPS } from '../data/apps'
import { useLauncherCommands } from '../data/launcherCommands'
import { AppsPage } from './AppsPage'

/** Stands in for the Shell, which registers the launcher commands once. */
function CommandProbe() {
  useLauncherCommands()
  const getCommands = useCommandList()
  const ref = useRef<HTMLOutputElement>(null)
  // Sibling effects run in order, so AppsPage has registered by the time this reads.
  useEffect(() => {
    if (ref.current) ref.current.textContent = getCommands().map((c) => c.label).join('|')
  }, [getCommands])
  return <output ref={ref} aria-label="commands" />
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <CommandsProvider>
        <AppsPage />
        <CommandProbe />
      </CommandsProvider>
    </MemoryRouter>,
  )

const link = (name: RegExp) => screen.getByRole('link', { name })
const opensSafely = (el: HTMLElement, href: string) => {
  expect(el).toHaveAttribute('href', href)
  expect(el).toHaveAttribute('target', '_blank')
  expect(el.getAttribute('rel')).toContain('noreferrer')
}

describe('AppsPage', () => {
  it('lists each app, opening the deployed one or its repo safely in a new tab', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'apps/' })).toBeInTheDocument()
    expect(screen.getByText('your other projects')).toBeInTheDocument()
    opensSafely(link(/^BELaude/), 'https://belaude.vercel.app')
    expect(link(/^BELaude/)).toHaveTextContent('Plan your path to Latin honors at UP: the semester GWA you need.')
    opensSafely(link(/^Sylvi/), 'https://github.com/Llenoxinn/sylvi')
    expect(screen.queryByRole('link', { name: /GitHub/ })).not.toBeInTheDocument()
  })

  it('Details keeps the repo links, the local folder and what is not deployed', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Details' }))
    opensSafely(link(/^BELaude on GitHub/), 'https://github.com/Llenoxinn/BELaude')
    opensSafely(link(/^Sylvi on GitHub/), 'https://github.com/Llenoxinn/sylvi')
    expect(screen.getByText('Not deployed. Local folder: ricus.')).toBeInTheDocument()
  })

  it('has a typed entry per app and registers palette commands', () => {
    expect(APPS.map((a) => a.id)).toEqual(['belaude', 'sylvi'])
    renderPage()
    expect(screen.getByLabelText('commands')).toHaveTextContent('Open BELaude|Open Sylvi')
  })
})
