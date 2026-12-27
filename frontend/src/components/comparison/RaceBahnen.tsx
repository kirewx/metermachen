import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import type { Comparison, ComparisonUser } from '../../api/client'
import { profilPfad } from '../profile/pfad'
import AuszeichnungsBadges from '../ui/AuszeichnungsBadges'
import Avatar from '../ui/Avatar'
import Card from '../ui/Card'
import Icon from '../ui/Icon'
import { useCurrentEvent } from '../ui/useCurrentEvent'
import { computeSinceLastSeen, describeSinceLastSeen } from './sinceLastSeen'
import { toDisplay, unitLabel, type UnitMode } from './unit'
import { userColor } from './userColor'

type StandProps = {
  ich: ComparisonUser
  users: ComparisonUser[]
  mode: UnitMode
  anteil: string
}

/** The viewer's own numbers on top, so nobody has to find their row first. */
function DeinStand({ ich, users, mode, anteil }: StandProps) {
  const hasMeters = ich.total_scaled_km > 0
  const erster = users.find((u) => u.rank === 1)
  const zweiter = users.find((u) => u.rank === 2)
  // The gap is a ranking figure, and the ranking is in MM: no gap in km mode.
  let abstand: string | null = null
  if (mode === 'mm' && hasMeters && users.length > 1) {
    if (ich.rank === 1 && zweiter) {
      abstand = `${Math.round(ich.total_scaled_km - zweiter.total_scaled_km)} MM Vorsprung`
    } else if (erster && ich.rank > 1) {
      abstand = `${Math.round(erster.total_scaled_km - ich.total_scaled_km)} MM bis Platz 1`
    }
  }
  return (
    <section aria-label="Dein Stand" className="rounded-2xl border border-line bg-card p-5">
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-mute">Dein Stand</p>
      <p className="mt-1 font-display text-6xl font-bold leading-none tabular-nums text-ink">
        {Math.round(toDisplay(ich.total_scaled_km, ich.total_real_km, mode))}
        <span className="ml-2 text-lg text-ink-mute">{unitLabel(mode)}</span>
      </p>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
        {hasMeters ? (
          <span className="font-bold text-ink">
            Platz {ich.rank} von {users.length}
          </span>
        ) : (
          <span>Noch keine Meter in diesem Zeitraum</span>
        )}
        {abstand && <span>{abstand}</span>}
      </p>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface">
        <div className="balken-wachsen h-full rounded-full bg-accent" style={{ width: anteil }} />
      </div>
    </section>
  )
}

export default function RaceBahnen({ data, mode = 'mm' }: { data: Comparison; mode?: UnitMode }) {
  const monthly = data.month != null
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => api.me() })
  // Who signed up for the event in the countdown bar above gets a ring.
  const { data: event } = useCurrentEvent()
  const angemeldet = new Set(event?.signups.map((s) => s.user_id))
  const { data: lastSeen } = useQuery({
    queryKey: ['comparison-last-seen', data.year],
    queryFn: () => api.lastSeenComparison(data.year),
    // Since-last-seen is a season feature; a month race has no snapshot.
    enabled: !monthly,
  })
  // "Jetzt" einmal beim Öffnen der Ansicht einfrieren — stabil über Re-Renders
  // und erfüllt die Purity-Regel (kein Date.now() im Render).
  const [nowMs] = useState(() => Date.now())
  const since = computeSinceLastSeen(data.users, monthly ? null : (lastSeen ?? null), nowMs)
  const [grown, setGrown] = useState(false)
  const marked = useRef(false)
  useEffect(() => {
    if (!since.active) return
    const t = setTimeout(() => setGrown(true), 60)
    return () => clearTimeout(t)
  }, [since.active])
  useEffect(() => {
    if (!since.active || marked.current) return
    const t = setTimeout(() => {
      // Only once the timer really fired: a cancelled one (Monat/Jahr toggle) re-arms.
      marked.current = true
      api.markComparisonSeen(data.year).catch(() => {})
    }, 1600)
    return () => clearTimeout(t)
  }, [since.active, data.year])
  const milestones = monthly ? [] : data.milestones
  // Month race has no goal: the leader sets the scale.
  const maxKm = Math.max(monthly ? 1 : data.goal_km, ...data.users.map((u) => u.total_scaled_km))
  const pct = (km: number) => `${Math.min(100, (km / maxKm) * 100)}%`
  const ids = data.users.map((u) => u.user_id)
  const ich = me ? data.users.find((u) => u.user_id === me.id) : undefined

  return (
    <div className="space-y-3">
      {since.active && (
        <div className="rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-ink">
          ⏱ {describeSinceLastSeen(since, data.users)}
        </div>
      )}
      {ich && <DeinStand ich={ich} users={data.users} mode={mode} anteil={pct(ich.total_scaled_km)} />}
      <Card className="py-1">
        {data.users.map((u) => {
          const eigene = u.user_id === me?.id
          const farbe = eigene ? 'var(--t-accent)' : userColor(u.user_id, ids)
          // Nobody leads with zero meters (first day of a month, empty season).
          const hasMeters = u.total_scaled_km > 0
          const seit = since.active ? since.perUser[u.user_id] : undefined
          const zuwachs = seit && seit.delta > 0 ? seit : undefined
          const dabei = event != null && angemeldet.has(u.user_id)
          return (
            <Link
              key={u.user_id}
              to={profilPfad(u.user_id, data.year)}
              aria-label={`Profil von ${u.display_name}${dabei ? `, angemeldet zum ${event.title}` : ''}`}
              aria-current={eigene ? 'true' : undefined}
              className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-line py-3 transition last:border-0 hover:opacity-80"
            >
              <span className="font-mono text-xs tabular-nums text-ink-mute">
                {hasMeters ? u.rank : '–'}
              </span>
              <div className="relative min-w-0">
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar value={u.avatar} size="sm" ring={dabei} />
                  <span
                    className={`truncate text-sm font-bold ${eigene ? 'text-accent' : 'text-ink'}`}
                  >
                    {u.display_name}
                  </span>
                  <AuszeichnungsBadges liste={u.auszeichnungen ?? []} anker="eltern" />
                  {u.km_factor !== 1 && (
                    <span
                      title="Handicap-Faktor"
                      className="shrink-0 font-mono text-[10px] text-ink-mute"
                    >
                      ×{u.km_factor}
                    </span>
                  )}
                  {zuwachs && (
                    <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-accent">
                      +{Math.round(zuwachs.delta)}
                    </span>
                  )}
                </div>
                <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-surface">
                  {zuwachs && (
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-ink-mute/40"
                      style={{ width: pct(zuwachs.prevScaled) }}
                    />
                  )}
                  <div
                    className={`absolute inset-y-0 left-0 rounded-full ${since.active ? '' : 'balken-wachsen'}`}
                    style={{
                      width:
                        since.active && !grown
                          ? pct(seit?.prevScaled ?? u.total_scaled_km)
                          : pct(u.total_scaled_km),
                      transition: since.active ? 'width 1.3s cubic-bezier(.2,.8,.2,1)' : undefined,
                      background: farbe,
                      opacity: eigene ? 1 : 0.75,
                    }}
                  />
                  {milestones.map((m) => (
                    <span
                      key={m.km}
                      className="absolute inset-y-0 w-px bg-card"
                      style={{ left: pct(m.km) }}
                    />
                  ))}
                </div>
              </div>
              <p className="text-right font-display text-xl font-bold tabular-nums text-ink">
                {Math.round(toDisplay(u.total_scaled_km, u.total_real_km, mode))}
                <span className="ml-1 font-mono text-[10px] font-normal text-ink-mute">
                  {unitLabel(mode)}
                </span>
              </p>
            </Link>
          )
        })}
      </Card>
      {!monthly && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px] text-ink-mute">
          {milestones.map((m) => (
            <span key={m.km} className="flex items-center gap-1" title={m.label}>
              <Icon name={m.icon} size={12} />
              <span className="tabular-nums">{m.km}</span>
            </span>
          ))}
          <span className="flex items-center gap-1 text-accent" title="Saisonziel">
            <Icon name="fahne" size={12} />
            <span className="font-bold tabular-nums">{data.goal_km}</span>
          </span>
        </p>
      )}
    </div>
  )
}
