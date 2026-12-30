import { useQuery } from '@tanstack/react-query'
import { api, queryString } from '../../api/client'
import { focusKey } from '../focus/focusApi'
import type { FocusRange } from '../focus/focusLib'
import type { FocusBlock } from './todayModel'

/** The focus blocks in a range, one by one: the skyline draws each as a building. */
export function useFocusSessions(range: FocusRange) {
  return useQuery({ queryKey: [...focusKey, 'sessions', range], queryFn: () => api<FocusBlock[]>(`/focus${queryString(range)}`) })
}
