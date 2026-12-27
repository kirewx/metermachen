import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, type AppEvent } from '../../api/client'
import Avatar from './Avatar'
import { useToast } from './Toast'
import { CURRENT_EVENT_KEY, useCurrentEvent } from './useCurrentEvent'

const MAX_AVATARE = 8

// Countdown to the group's next shared date (a city run, say): sign-up link,
// team name and discount code, and who has signed up. Shows nothing while there
// is no visible event.
export default function EventCountdown() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const { data: event } = useCurrentEvent()
  const umschalten = useMutation({
    mutationFn: (e: AppEvent) => (e.signed_up ? api.withdrawEvent(e.id) : api.signUpEvent(e.id)),
    onSuccess: (neu) => {
      queryClient.setQueryData(CURRENT_EVENT_KEY, neu)
      // The admin list shows the number of sign-ups.
      queryClient.invalidateQueries({ queryKey: ['events'] })
    },
    onError: (e) => {
      toast(e.message)
      // Over or hidden by now: show what the server says.
      queryClient.invalidateQueries({ queryKey: CURRENT_EVENT_KEY })
    },
  })
  if (!event) return null

  const heute = event.days_left <= 0
  const anzahl = event.signups.length
  const kopieren = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      toast('Code kopiert', 'ok')
    } catch {
      toast('Kopieren nicht möglich')
    }
  }

  return (
    <section
      aria-label="Nächstes Event"
      className="space-y-3 rounded-2xl border border-line bg-card px-4 py-3"
    >
      <div className="flex items-center gap-3">
        {!heute && (
          <span className="font-display text-4xl font-bold leading-none tabular-nums text-accent">
            {event.days_left}
          </span>
        )}
        <span className="min-w-0 flex-1 text-sm font-bold text-ink">
          {heute
            ? `Heute: ${event.title}`
            : `${event.days_left === 1 ? 'Tag' : 'Tage'} bis zum ${event.title}`}
        </span>
        {event.url && (
          <a
            href={event.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-full border border-accent/50 px-3 py-1.5 text-xs font-bold text-accent transition hover:bg-accent/10"
          >
            Anmelden ↗
          </a>
        )}
      </div>

      {(event.team_name || event.discount_code) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-soft">
          {event.team_name && (
            <span>
              Team: <span className="font-bold text-ink">{event.team_name}</span>
            </span>
          )}
          {event.discount_code && (
            <span className="flex items-center gap-2">
              <span>
                Code: <span className="font-mono font-bold text-ink">{event.discount_code}</span>
              </span>
              <button
                type="button"
                onClick={() => kopieren(event.discount_code!)}
                className="rounded-full border border-line px-2 py-0.5 text-xs text-ink-soft transition hover:border-accent hover:text-accent"
              >
                Kopieren
              </button>
            </span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {anzahl > 0 && (
          <ul aria-label="Angemeldet" className="flex items-center gap-2.5 pl-1">
            {event.signups.slice(0, MAX_AVATARE).map((s) => (
              <li key={s.user_id} className="flex">
                <Link
                  to={`/profil/${s.user_id}`}
                  aria-label={`${s.display_name}, angemeldet`}
                  title={s.display_name}
                  className="flex rounded-full transition hover:opacity-80"
                >
                  <Avatar value={s.avatar} size="sm" ring />
                </Link>
              </li>
            ))}
            {anzahl > MAX_AVATARE && (
              <li className="font-mono text-xs tabular-nums text-ink-mute">
                +{anzahl - MAX_AVATARE}
              </li>
            )}
          </ul>
        )}
        <span className="text-xs text-ink-mute">
          {anzahl === 0 ? 'Noch niemand dabei' : `${anzahl} dabei`}
        </span>
        <button
          type="button"
          aria-pressed={event.signed_up}
          disabled={umschalten.isPending}
          onClick={() => umschalten.mutate(event)}
          className={`ml-auto shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
            event.signed_up
              ? 'border-accent bg-accent/10 text-accent'
              : 'border-line text-ink-soft hover:border-accent hover:text-accent'
          }`}
        >
          {event.signed_up ? 'Angemeldet ✓' : 'Ich bin angemeldet'}
        </button>
      </div>
    </section>
  )
}
