import type { ImportItem, ImportStatus } from './importApi'

/** "Add 2, change 1": what the button is about to do. */
export function doing(items: Pick<ImportItem, 'status' | 'externalId'>[], chosen: Set<string>): string {
  const count = (status: ImportStatus) => items.filter((i) => i.status === status && chosen.has(i.externalId)).length
  const [add, change] = [count('new'), count('updated')]
  if (add && change) return `Add ${add}, change ${change}`
  if (change) return `Change ${change}`
  return add ? `Add ${add}` : 'Nothing ticked'
}
