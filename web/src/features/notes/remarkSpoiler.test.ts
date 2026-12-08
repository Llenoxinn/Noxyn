import type { Emphasis, Paragraph, Root } from 'mdast'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { describe, expect, it } from 'vitest'
import { SPOILER_CLASS, remarkSpoiler } from './remarkSpoiler'

function run(md: string): Root {
  const processor = unified().use(remarkParse).use(remarkSpoiler)
  return processor.runSync(processor.parse(md)) as Root
}

const spoilers = (tree: Root) =>
  (tree.children[0] as Paragraph).children.filter((n): n is Emphasis => n.data?.hProperties?.className?.[0] === SPOILER_CLASS)

describe('remarkSpoiler', () => {
  it('splits ||x|| into spoiler nodes and keeps surrounding text', () => {
    const tree = run('before ||secret|| after ||two||')
    const para = (tree.children[0] as Paragraph).children
    expect(spoilers(tree).map((s) => (s.children[0] as { value: string }).value)).toEqual(['secret', 'two'])
    expect(para.map((n) => n.type)).toEqual(['text', 'emphasis', 'text', 'emphasis'])
    expect(para[0]).toMatchObject({ value: 'before ' })
    expect(para[2]).toMatchObject({ value: ' after ' })
  })

  it('ignores unmatched or empty delimiters and inline code', () => {
    expect(spoilers(run('a || b'))).toHaveLength(0)
    expect(spoilers(run('a |||| b'))).toHaveLength(0)
    expect(spoilers(run('`x ||y|| z`'))).toHaveLength(0)
  })
})
