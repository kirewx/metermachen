import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'

// Countdown to the group's next shared date (a city run, say), with the sign-up
// link. Shows nothing while there is no visible event.
export default function EventCountdown() {
  const { data: event } = useQuery({
    queryKey: ['current-event'],
    queryFn: () => api.currentEvent(),
    staleTime: 60 * 60 * 1000,
  })
  if (!event) return null
  const heute = event.days_left <= 0
  return (
    <section
      aria-label="Nächstes Event"
      className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3"
    >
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
    </section>
  )
}
