import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CourseMark, Mark } from './Mark'

describe('Mark', () => {
  it('fills a course mark with its course colour, and anything else with the text colour', () => {
    const { container } = render(
      <>
        <Mark id="cmsc141" size={14} />
        <Mark id="logo" />
      </>,
    )
    const [course, logo] = container.querySelectorAll('svg')
    expect(course.getAttribute('width')).toBe('14')
    expect(logo.getAttribute('viewBox')).toBe('0 0 7 7')
    expect(course.querySelector('rect')?.getAttribute('fill')).toBe('var(--cmsc141)')
    expect(logo.querySelector('rect')?.getAttribute('fill')).toBe('currentColor')
  })
})

describe('CourseMark', () => {
  it('draws the mark of a course code', () => {
    const { container } = render(<CourseMark code="CMSC 141" />)
    expect(container.querySelector('svg.mark rect')?.getAttribute('fill')).toBe('var(--cmsc141)')
  })

  it('draws nothing for a code without a mark', () => {
    const { container } = render(
      <>
        <CourseMark code="DOJO" />
        <CourseMark code={null} />
      </>,
    )
    expect(container.querySelector('svg')).toBeNull()
  })
})
