import type { Parent, PhrasingContent, Root, Text } from 'mdast'
import { SKIP, visit } from 'unist-util-visit'

export const WIKILINK_CLASS = 'noxyn-wikilink'

const PATTERN = /\[\[([^[\]\n]+?)\]\]/g

/**
 * Remark plugin: turns `[[Note title]]` inside a text node into a
 * `<span class="noxyn-wikilink" data-title="Note title">` (via mdast `data.hName`). Resolving the
 * title to a note happens at render time. Code and inline code are separate node types, so they stay literal.
 */
export function remarkWikiLinks() {
  return (tree: Root) => {
    visit(tree, 'text', (node: Text, index, parent: Parent | undefined) => {
      if (!parent || index === undefined || !node.value.includes('[[')) return
      const out: PhrasingContent[] = []
      let last = 0
      for (const match of node.value.matchAll(PATTERN)) {
        const title = match[1].trim()
        if (!title) continue
        const start = match.index ?? 0
        if (start > last) out.push({ type: 'text', value: node.value.slice(last, start) })
        out.push({
          type: 'emphasis',
          children: [{ type: 'text', value: title }],
          data: { hName: 'span', hProperties: { className: [WIKILINK_CLASS], dataTitle: title } },
        })
        last = start + match[0].length
      }
      if (out.length === 0) return
      if (last < node.value.length) out.push({ type: 'text', value: node.value.slice(last) })
      parent.children.splice(index, 1, ...(out as typeof parent.children))
      return [SKIP, index + out.length]
    })
  }
}
