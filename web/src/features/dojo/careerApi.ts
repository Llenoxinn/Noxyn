import { useQuery } from '@tanstack/react-query'
import { api, queryString } from '../../api/client'
import type { DojoCategory } from './dojoApi'
import { dojoKey, useDojoMutationFor } from './dojoApi'

export type CareerTrack = 'offensive' | 'defensive' | 'networking' | 'ai'
export type CareerStatus = 'planned' | 'in-progress' | 'earned'

export interface CareerItem {
  id: string
  kind: 'cert' | 'course' | 'competition'
  track: CareerTrack
  provider: string
  title: string
  url: string
  level: 'starter' | 'intermediate' | 'advanced'
  cost: 'free' | 'free-coursera' | 'paid'
  costNote: string | null
  credential: 'exam' | 'badge' | 'certificate' | 'none'
  why: string
  dojo: DojoCategory[]
  verified: 'verified' | 'manual'
  checkedAt: string
  source: 'seed' | 'user'
}

export interface CareerProgress {
  itemId: string
  status: CareerStatus
  startedOn: string | null
  earnedOn: string | null
  credentialUrl: string | null
  updatedAt: string
}

export interface CareerItemView {
  item: CareerItem
  progress: CareerProgress | null
  prepCount: number
}

export const TRACKS: { value: CareerTrack; label: string }[] = [
  { value: 'offensive', label: 'Offensive security' },
  { value: 'defensive', label: 'Defensive security and forensics' },
  { value: 'networking', label: 'Networking' },
  { value: 'ai', label: 'AI engineering' },
]

export const COSTS: Record<CareerItem['cost'], string> = { free: 'Free', 'free-coursera': 'Free with Coursera (uni)', paid: 'Paid' }

export const LEVELS: Record<CareerItem['level'], string> = { starter: 'Starter', intermediate: 'Intermediate', advanced: 'Advanced' }

export const KINDS: Record<CareerItem['kind'], string> = { cert: 'Certification', course: 'Course', competition: 'Competition' }

export const CREDENTIALS: Record<CareerItem['credential'], string> = { exam: 'Exam', badge: 'Badge', certificate: 'Certificate', none: 'No credential' }

export const STATUSES: { value: CareerStatus; label: string }[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'earned', label: 'Earned' },
]

export function useCareerItems(filters: { track?: string; cost?: string; level?: string }) {
  return useQuery({ queryKey: [...dojoKey, 'career', filters], queryFn: () => api<CareerItemView[]>(`/dojo/career/items${queryString(filters)}`) })
}

export function useCareerResume() {
  return useQuery({ queryKey: [...dojoKey, 'career', 'resume'], queryFn: () => api<{ text: string }>('/dojo/career/resume') })
}

/** credentialUrl: undefined keeps the stored link, '' clears it. */
export function useSetCareerProgress() {
  return useDojoMutationFor((input: { id: string; status: CareerStatus; earnedOn?: string; credentialUrl?: string }) =>
    api<CareerItemView>(`/dojo/career/items/${encodeURIComponent(input.id)}/progress`, {
      method: 'PUT',
      body: { status: input.status, earnedOn: input.earnedOn || undefined, credentialUrl: input.credentialUrl },
    }))
}
