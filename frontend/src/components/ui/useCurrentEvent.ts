import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'

export const CURRENT_EVENT_KEY = ['current-event'] as const

/**
 * The event the group counts down to, with who signed up. One query shared by
 * the countdown bar, the ranking and the profile.
 */
export function useCurrentEvent() {
  return useQuery({
    queryKey: CURRENT_EVENT_KEY,
    queryFn: () => api.currentEvent(),
    staleTime: 5 * 60 * 1000,
  })
}
