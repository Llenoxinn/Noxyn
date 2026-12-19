import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../../api/hooks'
import FloatTool from './FloatTool'

const single = {
  format: 'single', hex: 'C0C80000', sign: 1, exponentBits: '10000001', fractionBits: '10010000000000000000000',
  exponent: 129, bias: 127, unbiased: 2, kind: 'normal', exact: '-6.25',
}
const double = { ...single, format: 'double', hex: 'C019000000000000', exponentBits: '10000000001', fractionBits: '1001'.padEnd(52, '0'), exponent: 1025, bias: 1023 }

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()

const renderTool = () =>
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <FloatTool />
    </QueryClientProvider>,
  )

beforeEach(() => {
  fetchMock.mockImplementation(() => Promise.resolve(Response.json([single, double])))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('FloatTool', () => {
  it('opens with a working example in both formats', async () => {
    renderTool()
    expect(await screen.findByText('C0C80000')).toBeInTheDocument()
    expect(screen.getByText('C019000000000000')).toBeInTheDocument()
    expect(screen.getByLabelText('single bits: sign 1, exponent 10000001, fraction 10010000000000000000000')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/theory/float/inspect', expect.objectContaining({ body: '{"value":"-6.25","from":"decimal"}' }))
  })

  it('reads hex when switched', async () => {
    const user = userEvent.setup({ delay: null })
    renderTool()
    await screen.findByText('C0C80000')
    fetchMock.mockImplementation(() => Promise.resolve(Response.json([single])))
    await user.click(screen.getByRole('radio', { name: 'Hex' }))
    const box = screen.getByLabelText('Hex', { selector: 'input' })
    await user.clear(box)
    await user.type(box, 'C0C80000{Enter}')
    expect(fetchMock).toHaveBeenLastCalledWith('/api/theory/float/inspect', expect.objectContaining({ body: '{"value":"C0C80000","from":"hex"}' }))
  })
})
