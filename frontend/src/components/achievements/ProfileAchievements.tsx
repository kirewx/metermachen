import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type Achievement } from '../../api/client'
import { useToast } from '../ui/Toast'
import AchievementsSection from './AchievementsSection'
import BadgeSlots from './BadgeSlots'

type Props = { userId: number; own: boolean }

// Own profile: full list with progress and showcase toggles.
// Someone else's: only what they unlocked, read-only.
export default function ProfileAchievements({ userId, own }: Props) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const { data: achievements = [], isLoading } = useQuery({
    queryKey: own ? ['achievements'] : ['user-achievements', userId],
    queryFn: () => (own ? api.achievements() : api.userAchievements(userId)),
  })
  const toggle = useMutation({
    mutationFn: ({ key, showcased }: { key: string; showcased: boolean }) =>
      api.patchAchievement(key, showcased),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['achievements'] })
      queryClient.invalidateQueries({ queryKey: ['comparison'] })
    },
    // E.g. a fourth badge: the server says why.
    onError: (e: Error) => toast(e.message),
  })
  if (isLoading) return <p className="text-sm text-ink-mute">Lädt…</p>
  const onToggle = own
    ? (a: Achievement) => toggle.mutate({ key: a.key, showcased: !(a.showcased ?? true) })
    : undefined
  return (
    <>
      {onToggle && <BadgeSlots achievements={achievements} onToggle={onToggle} />}
      <AchievementsSection achievements={achievements} onToggle={onToggle} />
    </>
  )
}
