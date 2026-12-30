import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, queryString } from '../../api/client'

export type LinkKind = 'syllabus' | 'handout' | 'classroom' | 'reference' | 'other'

/** title 1-200 chars; url must be http or https */
export interface CourseLinkInput {
  courseCode: string
  kind: LinkKind
  title: string
  url: string
}
export interface CourseLink extends CourseLinkInput {
  id: number
}

const linksKey = ['links'] as const

export function useCourseLinks(courseCode: string) {
  return useQuery({ queryKey: [...linksKey, courseCode], queryFn: () => api<CourseLink[]>(`/links${queryString({ courseCode })}`) })
}

/** Creates the link, or changes it when `id` is given. */
export function useSaveCourseLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: number; input: CourseLinkInput }) =>
      api<CourseLink>(id === undefined ? '/links' : `/links/${id}`, { method: id === undefined ? 'POST' : 'PUT', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: linksKey }),
  })
}

export function useDeleteCourseLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<void>(`/links/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: linksKey }),
  })
}
