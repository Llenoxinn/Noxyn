import type { Parent, PhrasingContent, Root, Text } from 'mdast'
import { SKIP, visit } from 'unist-util-visit'

export const SPOILER_CLASS = 'noxyn-spoiler'

const PATTERN = /\|\|([^|\n]+?)\|\|/g

/**
 * Remark plugin: turns `||text||` inside a text node into a `<span class="noxyn-spoiler">`
 * (via mdast `data.hName`). Code and inline code are separate node types, so they stay literal.
 * Spoilers cannot span other inline formatting (the delimiters must sit in one text run).
 */
export function remarkSpoiler() {
  return (tree: Root) => {
    visit(tree, 'text', (node: Text, index, parent: Parent | undefined) => {
      if (!parent || index === undefined || !node.value.includes('||')) return
      const out: PhrasingContent[] = []
      let last = 0
      for (const match of node.value.matchAll(PATTERN)) {
        const start = match.index ?? 0
        if (start > last) out.push({ type: 'text', value: node.value.slice(last, start) })
        out.push({
          type: 'emphasis',
          children: [{ type: 'text', value: match[1] }],
          data: { hName: 'span', hProperties: { className: [SPOILER_CLASS] } },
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
