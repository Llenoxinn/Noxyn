// Text helpers for the grammar lab.
import type { ParseTree, Rule } from '../theory/theoryApi'

/** One line per left side: "S → a S b | ε". */
export function ruleLines(rules: Rule[]): string[] {
  const byLeft = new Map<string, string[]>()
  for (const r of rules) {
    const alternatives = byLeft.get(r.left) ?? []
    alternatives.push(r.right.length ? r.right.join(' ') : 'ε')
    byLeft.set(r.left, alternatives)
  }
  return [...byLeft].map(([left, alternatives]) => `${left} → ${alternatives.join(' | ')}`)
}

/** Bracket form, like [S [A a] b]. */
export function treeText(tree: ParseTree): string {
  return tree.children.length ? `[${tree.symbol} ${tree.children.map(treeText).join(' ')}]` : tree.symbol
}
