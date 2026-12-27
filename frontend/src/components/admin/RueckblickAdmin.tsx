import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import Button from '../ui/Button'
import Collapsible from '../ui/Collapsible'
import { useToast } from '../ui/Toast'

export const RUECKBLICK_ADDON = 'rueckblick'

// Preview the season recap and decide when everyone gets to see theirs.
export default function RueckblickAdmin() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const { data: addons = [] } = useQuery({ queryKey: ['addons'], queryFn: () => api.addons() })
  const freigegeben = addons.some((a) => a.key === RUECKBLICK_ADDON && a.active)
  const schalten = useMutation({
    mutationFn: () => (freigegeben ? api.unreleaseWrap() : api.releaseWrap()),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ['addons'] })
      queryClient.invalidateQueries({ queryKey: ['feed'] })
      toast(r.released ? 'Rückblick für alle freigegeben' : 'Freigabe zurückgenommen', 'ok')
    },
    onError: (e) => toast(e.message),
  })

  return (
    <Collapsible title="Saison-Rückblick">
      <p className="mb-3 text-xs text-ink-mute">
        {freigegeben
          ? 'Freigegeben: Alle finden „Mein Rückblick“ in ihrem Profil, und im Feed steht ein Hinweis.'
          : 'Noch nicht freigegeben: Nur Admins sehen den Rückblick. Schau dir deinen an und gib ihn frei, wenn er passt.'}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/rueckblick"
          className="rounded-xl border border-line px-4 py-2 text-sm text-ink-soft transition hover:border-accent hover:text-accent"
        >
          Vorschau öffnen
        </Link>
        <Button
          variant={freigegeben ? 'ghost' : 'primary'}
          disabled={schalten.isPending}
          onClick={() => schalten.mutate()}
        >
          {freigegeben ? 'Freigabe zurücknehmen' : 'Für alle freigeben'}
        </Button>
      </div>
    </Collapsible>
  )
}
