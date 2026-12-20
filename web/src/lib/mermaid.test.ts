import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const initialize = vi.fn()
const render = vi.fn()
vi.mock('mermaid', () => ({ default: { initialize, render } }))

beforeEach(() => {
  vi.resetModules()
  initialize.mockClear()
  render.mockReset()
  render.mockResolvedValue({ svg: '<svg></svg>' })
})

afterEach(() => {
  document.documentElement.removeAttribute('data-theme')
})

describe('renderMermaid', () => {
  it('initializes once with the strict security level and renders', async () => {
    const { renderMermaid } = await import('./mermaid')
    await renderMermaid('a', 'graph TD; A-->B')
    await renderMermaid('b', 'graph TD; B-->C')
    expect(initialize).toHaveBeenCalledTimes(1)
    expect(initialize).toHaveBeenCalledWith(expect.objectContaining({ securityLevel: 'strict', startOnLoad: false, theme: 'default' }))
    expect(render).toHaveBeenCalledWith('b', 'graph TD; B-->C')
  })

  it('re-initializes when the color scheme changes', async () => {
    const { renderMermaid } = await import('./mermaid')
    await renderMermaid('a', 'x')
    document.documentElement.dataset.theme = 'dark'
    await renderMermaid('b', 'x')
    expect(initialize).toHaveBeenCalledTimes(2)
    expect(initialize).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'dark', securityLevel: 'strict' }))
    document.documentElement.dataset.theme = 'light'
    await renderMermaid('c', 'x')
    expect(initialize).toHaveBeenCalledTimes(3)
    expect(initialize).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'default' }))
  })

  it('uses the dark Mermaid theme for named dark themes', async () => {
    const { renderMermaid } = await import('./mermaid')
    document.documentElement.dataset.theme = 'midnight'
    await renderMermaid('a', 'x')
    expect(initialize).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'dark' }))
  })
})
