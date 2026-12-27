import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type AppEvent } from '../../api/client'
import Avatar from './Avatar'
import Icon from './Icon'
import { useToast } from './Toast'
import { CURRENT_EVENT_KEY, useCurrentEvent } from './useCurrentEvent'

const MAX_AVATARE = 8

// Countdown to the group's next shared date (a city run, say): sign-up link,
// team name and discount code, and who has signed up. Shows nothing while there
// is no visible event. Once the member has signed up, the bar folds down to the
// countdown line, so it does not fill a phone screen; a chevron opens it again.
export default function EventCountdown() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const { data: event } = useCurrentEvent()
  // What the member chose with the chevron; null follows the sign-up.
  const [manuell, setManuell] = useState<boolean | null>(null)
  const umschalten = useMutation({
    mutationFn: (e: AppEvent) => (e.signed_up ? api.withdrawEvent(e.id) : api.signUpEvent(e.id)),
    onSuccess: (neu) => {
      setManuell(null)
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
  const offen = manuell ?? !event.signed_up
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
      className={`rounded-2xl border border-line bg-card px-4 ${offen ? 'space-y-3 py-3' : 'py-1.5'}`}
    >
      <div className="flex items-center gap-3">
        {!heute && (
          <span
            className={`font-display font-bold leading-none tabular-nums text-accent ${
              offen ? 'text-4xl' : 'text-2xl'
            }`}
          >
            {event.days_left}
          </span>
        )}
        <span className="min-w-0 flex-1 text-sm font-bold text-ink">
          {heute
            ? `Heute: ${event.title}`
            : `${event.days_left === 1 ? 'Tag' : 'Tage'} bis zum ${event.title}`}
        </span>
        {offen && event.url && (
          <a
            href={event.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-full border border-accent/50 px-3 py-1.5 text-xs font-bold text-accent transition hover:bg-accent/10"
          >
            Anmelden ↗
          </a>
        )}
        {event.signed_up && (
          <button
            type="button"
            aria-expanded={offen}
            aria-label={offen ? 'Details ausblenden' : 'Details zeigen'}
            onClick={() => setManuell(!offen)}
            className="-mr-2 shrink-0 rounded-full p-2 text-ink-mute transition hover:text-accent"
          >
            <Icon name="chevron" size={14} className={`transition ${offen ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      {offen && (event.team_name || event.discount_code) && (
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

      {offen && (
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
      )}
    </section>
  )
}
