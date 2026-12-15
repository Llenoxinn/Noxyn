import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MarkdownView } from './MarkdownView'

const render_ = vi.fn()
const initialize = vi.fn()
vi.mock('./loadMermaid', () => ({
  loadMermaid: vi.fn(() => Promise.resolve({ initialize, render: render_ })),
}))
import { loadMermaid } from './loadMermaid'

beforeEach(() => {
  vi.clearAllMocks()
  render_.mockResolvedValue({ svg: '<svg data-testid="diagram"></svg>' })
})

describe('MarkdownView wiki links', () => {
  const notes = [{ id: 5, title: "Two's complement" }]
  const view = (source: string, onCreate = vi.fn()) =>
    render(
      <MemoryRouter>
        <MarkdownView source={source} wikiLinks={{ notes, onCreate }} />
      </MemoryRouter>,
    )

  it("links [[Two's complement]] to the note, case-insensitively", () => {
    view("See [[two's COMPLEMENT]].")
    expect(screen.getByRole('link', { name: "two's COMPLEMENT" })).toHaveAttribute('href', '/notes/5')
  })

  it('renders a missing link with a Create note button', async () => {
    const onCreate = vi.fn()
    view('See [[Unknown topic]].', onCreate)
    expect(screen.queryByRole('link')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Create note "Unknown topic"' }))
    expect(onCreate).toHaveBeenCalledWith('Unknown topic')
  })

  it('leaves [[x]] in code literal', () => {
    const { container } = view('`[[Unknown]]`\n\n```\n[[Fenced]]\n```')
    expect(container.querySelector('.md-wikilink')).toBeNull()
    expect(container.textContent).toContain('[[Unknown]]')
    expect(container.textContent).toContain('[[Fenced]]')
  })
})

describe('MarkdownView', () => {
  it('renders a GFM table', () => {
    render(<MarkdownView source={'| a | b |\n|---|---|\n| 1 | 2 |'} />)
    expect(screen.getByRole('columnheader', { name: 'a' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: '2' })).toBeInTheDocument()
  })

  it('renders inline math with KaTeX', () => {
    const { container } = render(<MarkdownView source="Area is $x^2$." />)
    expect(container.querySelector('.katex')).not.toBeNull()
    expect(container.querySelector('annotation')?.textContent).toBe('x^2')
  })

  it('highlights a code block', () => {
    const { container } = render(<MarkdownView source={'```sql\nSELECT id FROM users;\n```'} />)
    expect(container.querySelector('code.hljs.language-sql')).not.toBeNull()
    expect(container.querySelector('.hljs-keyword')?.textContent?.toUpperCase()).toBe('SELECT')
  })

  it('does not render raw HTML', () => {
    const { container } = render(<MarkdownView source={'<script>alert(1)</script><b>x</b>'} />)
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('b')).toBeNull()
  })

  it('lazy-loads mermaid only for mermaid blocks and shows the svg', async () => {
    render(<MarkdownView source="no diagram here" />)
    expect(loadMermaid).not.toHaveBeenCalled()

    render(<MarkdownView source={'```mermaid\ngraph TD; A-->B\n```'} />)
    await waitFor(() => expect(screen.getByRole('img', { name: 'Diagram' })).toBeInTheDocument())
    expect(loadMermaid).toHaveBeenCalledTimes(1)
    expect(render_).toHaveBeenCalledWith(expect.any(String), 'graph TD; A-->B')
  })

  it('shows mermaid errors inline', async () => {
    render_.mockRejectedValue(new Error('Parse error on line 1'))
    render(<MarkdownView source={'```mermaid\nnonsense\n```'} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Parse error on line 1')
  })

  it('leaves ||spoilers|| literal outside review mode', () => {
    render(<MarkdownView source="The answer is ||42||." />)
    expect(screen.getByText('The answer is ||42||.')).toBeInTheDocument()
  })

  it('reveals spoilers in review mode by click, Enter and Space', async () => {
    const user = userEvent.setup()
    render(<MarkdownView review source="A ||one|| B ||two|| C ||three||" />)
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(3)
    buttons.forEach((b) => expect(b).toHaveAttribute('aria-expanded', 'false'))

    await user.click(buttons[0])
    expect(buttons[0]).toHaveAttribute('aria-expanded', 'true')

    buttons[1].focus()
    await user.keyboard('{Enter}')
    expect(buttons[1]).toHaveAttribute('aria-expanded', 'true')

    buttons[2].focus()
    await user.keyboard(' ')
    expect(buttons[2]).toHaveAttribute('aria-expanded', 'true')
  })

  it('does not treat ||x|| in code as a spoiler', () => {
    render(<MarkdownView review source={'Use `a || b || c` here'} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
