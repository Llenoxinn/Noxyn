export type Course = {
  code: string
  title: string
  type: 'GE' | 'Major' | 'PE'
  units: number
  credited: boolean
}

export async function fetchCourses(): Promise<Course[]> {
  const response = await fetch('/api/courses')
  if (!response.ok) {
    throw new Error(`GET /api/courses failed with status ${response.status}`)
  }
  return response.json()
}
