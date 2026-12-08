/** Groups items by courseCode, keeping first-seen order of courses and the order within each. */
export function groupByCourse<T extends { courseCode: string }>(items: T[]): { courseCode: string; items: T[] }[] {
  const map = new Map<string, T[]>()
  for (const item of items) map.set(item.courseCode, [...(map.get(item.courseCode) ?? []), item])
  return [...map].map(([courseCode, list]) => ({ courseCode, items: list }))
}
