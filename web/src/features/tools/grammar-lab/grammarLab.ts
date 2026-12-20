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

/** Adds ε as an alternative of the last rule, keeping any trailing new lines. */
export function addEpsilon(text: string): string {
  const body = text.trimEnd()
  const tail = text.slice(body.length)
  if (body === '') return `S -> ε${tail}`
  return /(->|→|\|)$/.test(body) ? `${body} ε${tail}` : `${body} | ε${tail}`
}

/** Bracket form, like [S [A a] b]. */
export function treeText(tree: ParseTree): string {
  return tree.children.length ? `[${tree.symbol} ${tree.children.map(treeText).join(' ')}]` : tree.symbol
}
