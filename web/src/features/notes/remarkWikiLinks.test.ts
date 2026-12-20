import type { Paragraph, Root } from 'mdast'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { describe, expect, it } from 'vitest'
import { WIKILINK_CLASS, remarkWikiLinks } from './remarkWikiLinks'

function run(md: string): Root {
  const processor = unified().use(remarkParse).use(remarkWikiLinks)
  return processor.runSync(processor.parse(md)) as Root
}

const links = (tree: Root) =>
  (tree.children[0] as Paragraph).children.filter((n) => (n.data as { hProperties?: { className?: string[] } } | undefined)?.hProperties?.className?.[0] === WIKILINK_CLASS)

describe('remarkWikiLinks', () => {
  it('turns [[Title]] into a wiki-link node with the title and keeps surrounding text', () => {
    const tree = run("see [[Two's complement]] and [[Other]] now")
    const para = (tree.children[0] as Paragraph).children
    expect(links(tree).map((n) => (n.data as { hProperties: { dataTitle: string } }).hProperties.dataTitle)).toEqual(["Two's complement", 'Other'])
    expect(para.map((n) => n.type)).toEqual(['text', 'emphasis', 'text', 'emphasis', 'text'])
    expect(para[0]).toMatchObject({ value: 'see ' })
    expect(para[4]).toMatchObject({ value: ' now' })
  })

  it('trims the title and ignores empty or unclosed brackets', () => {
    expect(links(run('[[  Padded  ]]'))).toHaveLength(1)
    expect((links(run('[[  Padded  ]]'))[0].data as { hProperties: { dataTitle: string } }).hProperties.dataTitle).toBe('Padded')
    expect(links(run('[[]] and [[ ]] and [[open'))).toHaveLength(0)
  })

  it('skips inline code and fenced code blocks', () => {
    expect(links(run('`[[Code]]`'))).toHaveLength(0)
    const tree = run('```\n[[Fenced]]\n```')
    expect(JSON.stringify(tree)).not.toContain(WIKILINK_CLASS)
  })
})
