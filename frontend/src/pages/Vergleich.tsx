import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import type { Challenge } from '../api/client'
import ChallengeRennen from '../components/comparison/ChallengeRennen'
import Hoehenmeter from '../components/comparison/Hoehenmeter'
import JahresVerlauf from '../components/comparison/JahresVerlauf'
import { CURRENT_MONTH, defaultMonth } from '../components/comparison/period'
import PeriodControl from '../components/comparison/PeriodControl'
import RaceBahnen from '../components/comparison/RaceBahnen'
import SportMix from '../components/comparison/SportMix'
import { useUnitMode } from '../components/comparison/unit'
import { usePeriodMode } from '../components/comparison/usePeriodMode'
import { useStoredChoice } from '../components/comparison/useStoredChoice'
import WarmupArchiv from '../components/comparison/WarmupArchiv'
import EventCountdown from '../components/ui/EventCountdown'
import Icon from '../components/ui/Icon'
import { aktiveSeason, saisonLabel } from '../components/ui/season'
import { useToast } from '../components/ui/Toast'

const ANSICHTEN = [
  { key: 'rennen', label: 'Rennen', icon: 'fahne' },
  { key: 'verlauf', label: 'Verlauf', icon: 'chart' },
  { key: 'sportmix', label: 'Sport-Mix', icon: 'medaille' },
  { key: 'hoehenmeter', label: 'Höhenmeter', icon: 'berg' },
] as const
type Ansicht = (typeof ANSICHTEN)[number]['key']

const VIEW_KEY = 'mm_vergleich_view'
const VIEW_KEYS: readonly Ansicht[] = ANSICHTEN.map((a) => a.key)

/** Last opened view tab, remembered in the browser; unknown stored values fall back to Rennen. */
function useStoredView() {
  return useStoredChoice(VIEW_KEY, VIEW_KEYS, 'rennen')
}

/** Views that can be shown per month; the others always cover the whole season. */
const MONTH_VIEWS: readonly Ansicht[] = ['rennen', 'verlauf', 'sportmix']

/** Challenges with a race to show: running or finished, oldest first. */
function gestarteteChallenges(alle: Challenge[]): Challenge[] {
  return alle
    .filter((c) => c.status === 'laufend' || c.status === 'beendet')
    .sort((a, b) => a.period_start.localeCompare(b.period_start) || a.id - b.id)
}

/** Default pick: the most recent running challenge, else the last finished one. */
function standardChallenge(liste: Challenge[]): Challenge | null {
  return [...liste].reverse().find((c) => c.status === 'laufend') ?? liste.at(-1) ?? null
}

/** Wertet den `?strava=`-Param nach dem OAuth-Rücksprung aus: Toast + Param entfernen. */
function useStravaRedirectHinweis() {
  const [params, setParams] = useSearchParams()
  const toast = useToast()
  const queryClient = useQueryClient()
  const bearbeitet = useRef(false)
  useEffect(() => {
    const s = params.get('strava')
    if (!s || bearbeitet.current) return
    bearbeitet.current = true
    if (s === 'connected') {
      toast('Mit Strava verbunden', 'ok')
      queryClient.invalidateQueries({ queryKey: ['strava-status'] })
    } else if (s === 'denied') {
      toast('Strava-Verbindung abgebrochen')
    } else if (s === 'consent') {
      toast('Bitte stimme zuerst der Anzeige deiner Aktivitäten im Ranking zu.')
    } else {
      toast('Strava-Verbindung fehlgeschlagen. Bitte erneut versuchen.')
    }
    params.delete('strava')
    setParams(params, { replace: true })
  }, [params, setParams, toast, queryClient])
}

export default function Vergleich() {
  const [ansicht, setAnsicht] = useStoredView()
  const { mode, toggle: toggleUnit } = useUnitMode()
  useStravaRedirectHinweis()
  const { data: seasons = [] } = useQuery({ queryKey: ['seasons'], queryFn: api.seasons })
  const [gewaehlt, setGewaehlt] = useState<number | null>(null)
  const [archiv, setArchiv] = useState(false)
  const [gespeicherterModus, setPeriod] = usePeriodMode()
  // Challenge races only exist for the Rennen view and need a started challenge.
  // The full list is expensive (live standings), so only Rennen loads it; with
  // the challenges add-on off it fails and simply stays empty.
  const challengeQuery = useQuery({
    queryKey: ['challenges'],
    queryFn: api.challenges,
    retry: false,
    enabled: ansicht === 'rennen',
  })
  const challenges = gestarteteChallenges(challengeQuery.data ?? [])
  const [challengeId, setChallengeId] = useState<number | null>(null)
  const challengeMoeglich = ansicht === 'rennen' && challenges.length > 0
  // A stored Challenge mode waits for the list instead of flashing the month race;
  // it only falls back once the list has arrived without a started challenge or failed.
  const challengesLaden =
    gespeicherterModus === 'challenge' && ansicht === 'rennen' && challengeQuery.isPending
  const period =
    gespeicherterModus === 'challenge' && !challengeMoeglich && !challengesLaden
      ? 'month'
      : gespeicherterModus
  const gewaehlteChallenge =
    challenges.find((c) => c.id === challengeId) ?? standardChallenge(challenges)
  // The month the user stepped to; null means "the season's default month".
  const [month, setMonth] = useState<string | null>(null)
  const [today] = useState(() => new Date())
  const aktive = aktiveSeason(seasons)?.year ?? new Date().getFullYear()
  const year = gewaehlt ?? aktive

  const monthViews = MONTH_VIEWS.includes(ansicht)
  const wantsMonth = period === 'month' && monthViews
  // One request per mode. Every response carries the month axis, and without a
  // stepped month the server picks the season's default one.
  const wantsChallenge = period === 'challenge'
  const seasonQuery = useQuery({
    queryKey: ['comparison', year],
    queryFn: () => api.comparison(year),
    // Also in challenge mode: the month axis keeps the Monat pill usable.
    enabled: !archiv && !wantsMonth,
  })
  const requestedMonth = month ?? CURRENT_MONTH
  const monthQuery = useQuery({
    queryKey: ['comparison', year, requestedMonth],
    queryFn: () => api.comparison(year, requestedMonth),
    enabled: !archiv && wantsMonth,
    // Keep the previous month on screen while stepping, instead of a blank flash.
    // Never across seasons: their numbers would sit under the wrong label.
    placeholderData: (prev) => (prev?.year === year ? prev : undefined),
  })
  const { data, error } = wantsMonth ? monthQuery : seasonQuery
  const months = (data ?? seasonQuery.data ?? monthQuery.data)?.months ?? []
  // Until the axis has arrived, month mode shows a waiting stepper, not the season one.
  const loading = wantsMonth && monthQuery.isPending
  const resolvedMonth = monthQuery.isPlaceholderData
    ? defaultMonth(months, today)
    : (monthQuery.data?.month ?? null)
  const shownMonth = wantsMonth ? (month ?? resolvedMonth) : null
  const years = [...seasons]
    .sort((a, b) => a.year - b.year)
    .map((s) => ({ year: s.year, label: saisonLabel(s) }))

  if (archiv) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setArchiv(false)}
          className="text-sm text-ink-mute underline transition hover:text-ink"
        >
          Zurück zum Vergleich
        </button>
        <WarmupArchiv year={aktive} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <EventCountdown />
      <div className="flex flex-wrap items-end gap-2">
        {ANSICHTEN.map((a) => (
          <button
            key={a.key}
            onClick={() => setAnsicht(a.key)}
            className={`flex items-center gap-1.5 px-4 py-1 text-sm transition ${
              ansicht === a.key
                ? 'font-bold text-accent [text-shadow:var(--t-glow)]'
                : 'text-ink-mute hover:text-ink'
            }`}
          >
            <Icon name={a.icon} size={14} />
            {a.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PeriodControl
          // A season without months can only be shown as a whole.
          mode={wantsChallenge ? 'challenge' : !loading && months.length === 0 ? 'year' : period}
          showModeToggle={monthViews}
          years={years}
          year={year}
          months={months}
          month={shownMonth}
          loading={loading}
          today={today}
          onModeChange={(next) => {
            setPeriod(next)
            setMonth(null)
          }}
          onYearChange={(next) => {
            // Months belong to one season, so a season change falls back to its default month.
            setGewaehlt(next)
            setMonth(null)
          }}
          onMonthChange={setMonth}
          challenges={
            challengeMoeglich ? challenges.map((c) => ({ id: c.id, label: c.title })) : []
          }
          challengeId={gewaehlteChallenge?.id ?? null}
          challengesLoading={challengesLaden}
          onChallengeChange={setChallengeId}
        />
        {/* Höhenmeter sind roh, Challenges haben ihre eigene Metrik — dort kein MM/km-Umschalter. */}
        {ansicht !== 'hoehenmeter' && !wantsChallenge && (
          <div className="ml-auto flex overflow-hidden rounded-full border border-line text-xs">
            <button
              type="button"
              onClick={() => {
                if (mode !== 'mm') toggleUnit()
              }}
              className={`px-3 py-1 font-bold transition ${
                mode === 'mm' ? 'bg-accent text-accent-ink' : 'text-ink-mute hover:text-ink'
              }`}
            >
              MM
            </button>
            <button
              type="button"
              onClick={() => {
                if (mode !== 'km') toggleUnit()
              }}
              className={`px-3 py-1 font-bold transition ${
                mode === 'km' ? 'bg-accent text-accent-ink' : 'text-ink-mute hover:text-ink'
              }`}
            >
              km
            </button>
          </div>
        )}
      </div>
      {wantsChallenge && gewaehlteChallenge && (
        <ChallengeRennen ch={gewaehlteChallenge} today={today} />
      )}
      {challengesLaden && <p className="p-8 text-center text-sm text-ink-mute">Lädt…</p>}
      {!wantsChallenge && error && <p className="text-sm text-danger">{error.message}</p>}
      {!wantsChallenge && data && ansicht === 'rennen' && <RaceBahnen data={data} mode={mode} />}
      {data && ansicht === 'verlauf' && <JahresVerlauf data={data} mode={mode} />}
      {data && ansicht === 'sportmix' && <SportMix data={data} mode={mode} />}
      {data && ansicht === 'hoehenmeter' && <Hoehenmeter data={data} />}
      <div className="pt-2 text-center">
        <button
          type="button"
          onClick={() => setArchiv(true)}
          className="text-xs text-ink-mute underline transition hover:text-ink"
        >
          Warm-up-Archiv
        </button>
      </div>
    </div>
  )
}
