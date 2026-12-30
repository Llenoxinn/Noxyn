import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, queryString } from '../../api/client'
import { keys } from '../../api/hooks'
import type { Note } from '../../api/types'

// Mirrors docs/specs/m7-dojo.md and src/Noxyn.Api/Dojo. Enum-like fields are string unions.

export type DojoKind = 'challenge' | 'lesson' | 'writeup' | 'setup'
export type DojoCategory = 'web' | 'forensics' | 'pwn' | 'reversing' | 'stego' | 'osint'
export type DojoWarning = 'live-malware' | 'untrusted-binary' | 'large-download'
export type DojoMode = 'solve' | 'learn' | 'light'
export type DojoStatus = 'solved' | 'attempted' | 'skipped'
export type DojoSlot = 'challenge' | 'lesson' | 'writeup' | 'setup'

export interface DojoItem {
  id: string
  kind: DojoKind
  category: DojoCategory
  platform: string
  title: string
  url: string
  rung: number
  difficulty: number
  estMinutes: number
  requires: string[]
  learn: string
  warnings: DojoWarning[]
  writeupUrl: string | null
  forItem: string | null
  pairs: string[]
  verified: 'verified' | 'manual'
  checkedAt: string
  source: 'seed' | 'user'
}

export interface DojoCheckIn {
  id: number
  itemId: string
  date: string
  status: DojoStatus
  learned: string | null
  stuck: string | null
  minutes: number | null
  noteId: number | null
  createdAt: string
}

export interface DojoDayItem {
  slot: DojoSlot
  order: number
  item: DojoItem
  checkIn: DojoCheckIn | null
}

export interface DojoDay {
  date: string
  mode: DojoMode
  category: DojoCategory | 'review'
  rerollUsed: boolean
  items: DojoDayItem[]
  blockedBy: string[]
}

export interface DojoPending {
  pending: true
  suggestedCategory: DojoCategory | 'review'
}

export interface DojoStats {
  streak: number
  rungs: { category: DojoCategory; solved: number; total: number; levels?: number[] }[]
  heatmap: { date: string; count: number }[]
  platforms: { platform: string; solved: number; attempted: number; stuck: number }[]
}

export interface DojoTechnique {
  checkInId: number
  itemId: string
  title: string
  platform: string
  category: DojoCategory
  kind: DojoKind
  url: string
  text: string
  date: string
}

export interface DojoItemView {
  item: DojoItem
  dead: boolean
  status: DojoStatus | null
}

export interface DojoChecklistEntry {
  value: string
  setupItemId: string | null
  manual: boolean
}

export interface DojoSettings {
  challengeCount: number
  weekdayMap: string[]
  setup: string[]
  checklist: DojoChecklistEntry[]
}

export interface DojoCheckInInput {
  itemId: string
  status: DojoStatus
  learned?: string
  stuck?: string
  minutes?: number
}

export const dojoKey = ['dojo'] as const

export function isDojoDay(value: unknown): value is DojoDay {
  return typeof value === 'object' && value !== null && Array.isArray((value as DojoDay).items)
}

export function useDojoToday() {
  return useQuery({ queryKey: [...dojoKey, 'today'], queryFn: () => api<DojoDay | DojoPending>('/dojo/today') })
}

export function useDojoStats() {
  return useQuery({ queryKey: [...dojoKey, 'stats'], queryFn: () => api<DojoStats>('/dojo/stats') })
}

export function useDojoTechniques(filters: { q?: string; category?: string }) {
  return useQuery({ queryKey: [...dojoKey, 'techniques', filters], queryFn: () => api<DojoTechnique[]>(`/dojo/techniques${queryString(filters)}`) })
}

export function useDojoItems(filters: { category?: string; kind?: string; q?: string; dead?: boolean }) {
  return useQuery({ queryKey: [...dojoKey, 'items', filters], queryFn: () => api<DojoItemView[]>(`/dojo/items${queryString(filters)}`) })
}

export function useDojoSettings() {
  return useQuery({ queryKey: [...dojoKey, 'settings'], queryFn: () => api<DojoSettings>('/dojo/settings') })
}

/** Every Dojo mutation refreshes every Dojo query: today, stats, items and settings all derive from check-ins. */
export function useDojoMutationFor<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: dojoKey }),
  })
}

export function useStartDojoDay() {
  return useDojoMutationFor((input: { mode: DojoMode; category?: string }) => api<DojoDay>('/dojo/today', { method: 'POST', body: input }))
}

export function useRerollDojo() {
  return useDojoMutationFor((itemId: string) => api<DojoDay>('/dojo/today/reroll', { method: 'POST', body: { itemId } }))
}

export function useDojoCheckIn() {
  return useDojoMutationFor((input: DojoCheckInInput) => api<DojoCheckIn>('/dojo/checkins', { method: 'POST', body: input }))
}

/**
 * Promotes a check-in to a DOJO note. The handlers live on the mutation, not on mutate(): the toast that triggers
 * it outlives the check-in sheet, and per-call mutate callbacks are dropped once their component unmounts.
 */
export function usePromoteCheckIn(handlers: { onSuccess?: (note: Note) => void; onError?: () => void } = {}) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (checkInId: number) => api<Note>(`/dojo/checkins/${checkInId}/promote`, { method: 'POST', body: {} }),
    onSuccess: async (note) => {
      await qc.invalidateQueries({ queryKey: dojoKey })
      await qc.invalidateQueries({ queryKey: keys.notes })
      handlers.onSuccess?.(note)
    },
    onError: () => handlers.onError?.(),
  })
}

export function useReportDeadLink() {
  return useDojoMutationFor(({ itemId, dead }: { itemId: string; dead: boolean }) =>
    api<void>(`/dojo/items/${encodeURIComponent(itemId)}/dead-link`, { method: dead ? 'POST' : 'DELETE' }))
}

/**
 * Saves run one after another, so the last tap wins. Only the last one to settle refetches, or an earlier answer
 * would draw over a later tap. `onError` sits on the mutation: mutate() callbacks only fire for the last call.
 */
export function useSaveDojoSettings(onError: () => void) {
  const qc = useQueryClient()
  const mutationKey = [...dojoKey, 'save-settings']
  return useMutation({
    mutationKey,
    scope: { id: 'dojo-settings' },
    mutationFn: (input: { challengeCount: number; weekdayMap: string[]; setup?: string[] }) =>
      api<DojoSettings>('/dojo/settings', { method: 'PUT', body: input }),
    onError,
    // This save still counts as running here.
    onSettled: () => (qc.isMutating({ mutationKey }) === 1 ? qc.invalidateQueries({ queryKey: dojoKey }) : undefined),
  })
}
