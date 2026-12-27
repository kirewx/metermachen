import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../api/client'
import { profilAchsen } from '../components/profile/achsen'
import { bestimmeTyp } from '../components/profile/typ'
import { aktiveSeason } from '../components/ui/season'
import { buildCards } from '../components/wrap/cards'
import WrapViewer from '../components/wrap/WrapViewer'

function Hinweis({ text, zurueck }: { text: string; zurueck: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="text-sm text-ink-soft">{text}</p>
      <Link to={zurueck} className="text-sm font-bold text-accent hover:underline">
        ← Zurück
      </Link>
    </div>
  )
}

// The season recap as a full-screen story, outside the normal app chrome.
// `?jahr=` picks a season; without it the running one.
export default function Rueckblick() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => api.me() })
  const { data: seasons } = useQuery({ queryKey: ['seasons'], queryFn: () => api.seasons() })
  const jahrParam = Number(params.get('jahr'))
  const year =
    Number.isInteger(jahrParam) && jahrParam > 0
      ? jahrParam
      : seasons
        ? (aktiveSeason(seasons)?.year ?? new Date().getFullYear())
        : null
  const wrap = useQuery({
    queryKey: ['wrap', year],
    queryFn: () => api.wrap(year as number),
    enabled: year !== null,
    retry: false,
  })
  // Only for the "Dein Typ" chip; the recap works without it.
  const comparison = useQuery({
    queryKey: ['comparison', year],
    queryFn: () => api.comparison(year as number),
    enabled: year !== null,
    retry: false,
  })

  const zurueck = me ? `/profil/${me.id}` : '/'
  if (wrap.error) {
    const gesperrt = wrap.error instanceof ApiError && wrap.error.status === 403
    return (
      <Hinweis
        text={gesperrt ? 'Der Rückblick ist noch nicht freigegeben.' : wrap.error.message}
        zurueck={zurueck}
      />
    )
  }
  // Wait for the comparison too, so the type chip does not pop in mid-story.
  if (!wrap.data || !me || comparison.isPending) {
    return <p className="p-8 text-sm text-ink-mute">Lädt…</p>
  }

  const ich = comparison.data?.users.find((u) => u.user_id === me.id)
  const typ =
    ich && comparison.data
      ? bestimmeTyp(ich, comparison.data.users, profilAchsen(ich, comparison.data.users)).label
      : null
  const cards = buildCards(wrap.data, typ)
  if (cards.length === 0) {
    return <Hinweis text="Noch keine Aktivitäten in dieser Saison." zurueck={zurueck} />
  }
  return <WrapViewer cards={cards} name={me.display_name} onClose={() => navigate(zurueck)} />
}
