import { useEffect, useRef } from 'react'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { CommandsProvider } from '../shell/commands'
import { useCommandList } from '../shell/commandsRegistry'
import { APPS } from '../data/apps'
import { useLauncherCommands } from '../data/launcherCommands'
import { AppsPage } from './AppsPage'

vi.setConfig({ testTimeout: 30000 })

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

const tree = (
  <MemoryRouter>
    <CommandsProvider>
      <AppsPage />
      <CommandProbe />
    </CommandsProvider>
  </MemoryRouter>
)
const renderPage = () => render(tree)

describe('AppsPage', () => {
  it('renders BELaude with a live link and repo link that open safely in a new tab', () => {
    renderPage()
    const card = screen.getByRole('heading', { name: 'BELaude' }).closest('.app-card') as HTMLElement
    expect(within(card).getByText('Plan your path to Latin honors at UP: the semester GWA you need.')).toBeInTheDocument()
    const open = within(card).getByRole('link', { name: /Open BELaude/ })
    expect(open).toHaveAttribute('href', 'https://belaude.vercel.app')
    expect(open).toHaveAttribute('target', '_blank')
    expect(open).toHaveAttribute('rel', 'noopener noreferrer')
    const repo = within(card).getByRole('link', { name: /GitHub/ })
    expect(repo).toHaveAttribute('href', 'https://github.com/Llenoxinn/BELaude')
    expect(repo).toHaveAttribute('rel', 'noopener noreferrer')
    expect(within(card).queryByText('Not deployed')).not.toBeInTheDocument()
  })

  it('shows Sylvi as not deployed with only a repo link', () => {
    renderPage()
    const card = screen.getByRole('heading', { name: 'Sylvi' }).closest('.app-card') as HTMLElement
    expect(within(card).getByText('Not deployed')).toBeInTheDocument()
    expect(within(card).queryByRole('link', { name: /^Open/ })).not.toBeInTheDocument()
    const repo = within(card).getByRole('link', { name: /GitHub/ })
    expect(repo).toHaveAttribute('href', 'https://github.com/Llenoxinn/sylvi')
    expect(repo).toHaveAttribute('rel', 'noopener noreferrer')
    expect(within(card).getByText('ricus')).toBeInTheDocument()
  })

  it('has a typed entry per app and registers palette commands', () => {
    expect(APPS.map((a) => a.id)).toEqual(['belaude', 'sylvi'])
    renderPage()
    expect(screen.getByLabelText('commands')).toHaveTextContent('Open BELaude|Open Sylvi')
  })
})
