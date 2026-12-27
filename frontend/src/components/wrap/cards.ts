import type { Wrap } from '../../api/client'

/** At most this many sports get their own row on the mix card. */
const MAX_SPORTARTEN = 4

export type MixRow = { name: string; color: string; mm: number }

export type WrapCardData =
  | {
      kind: 'saison'
      label: string
      totalMm: number
      activities: number
      days: number
      bestWeekMm: number | null
    }
  | {
      kind: 'laengste'
      km: number
      category: string
      date: string
      /** Longest duration of the season, whichever activity it was. */
      minutes: number | null
      /** Set when the longest time was a different activity than the longest distance. */
      andereZeit: { category: string; date: string } | null
    }
  | { kind: 'sportmix'; top: string; rows: MixRow[]; count: number; typ: string | null }
  | { kind: 'abzeichen'; count: number; emojis: string[]; milestones: string[] }
  | { kind: 'challenge'; won: boolean; title: string; periodEnd: string; more: number }
  | { kind: 'ueberblick'; label: string; rows: { label: string; value: string }[] }

const zahl = (n: number) => Math.round(n).toLocaleString('de-DE')

export function formatDauer(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

export function formatTag(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })
}

/**
 * The recap as a list of story cards. Pure: cards without data are left out, so
 * the viewer only ever shows something worth showing. `typ` is the Sportler-Typ
 * label from the profile, if it is known.
 */
export function buildCards(wrap: Wrap, typ: string | null): WrapCardData[] {
  if (wrap.activity_count === 0) return []
  const cards: WrapCardData[] = [
    {
      kind: 'saison',
      label: wrap.label,
      totalMm: Math.round(wrap.total_mm),
      activities: wrap.activity_count,
      days: wrap.active_days,
      bestWeekMm: wrap.best_week ? Math.round(wrap.best_week.mm) : null,
    },
  ]

  const strecke = wrap.longest_distance
  const zeit = wrap.longest_duration
  if (strecke && strecke.km !== null) {
    const gleiche = zeit !== null && zeit.category === strecke.category && zeit.date === strecke.date
    cards.push({
      kind: 'laengste',
      km: strecke.km,
      category: strecke.category,
      date: strecke.date,
      minutes: zeit?.minutes ?? null,
      andereZeit: zeit && !gleiche ? { category: zeit.category, date: zeit.date } : null,
    })
  }

  if (wrap.categories.length > 0) {
    const rows: MixRow[] = wrap.categories.slice(0, MAX_SPORTARTEN)
    const rest = wrap.categories.slice(MAX_SPORTARTEN)
    if (rest.length > 0) {
      rows.push({
        name: 'Weitere',
        color: '#5e7a83',
        mm: rest.reduce((sum, c) => sum + c.mm, 0),
      })
    }
    cards.push({
      kind: 'sportmix',
      top: wrap.categories[0].name,
      rows,
      count: wrap.categories.length,
      typ,
    })
  }

  if (wrap.achievements_count > 0 || wrap.milestones.length > 0) {
    cards.push({
      kind: 'abzeichen',
      count: wrap.achievements_count,
      emojis: wrap.achievement_emojis,
      milestones: wrap.milestones.map((m) => m.label || `${zahl(m.km)} MM`),
    })
  }

  // Newest first from the server; a win beats a reached goal, however old.
  const siege = wrap.challenges.filter((c) => c.won)
  const held = siege[0] ?? wrap.challenges[0]
  if (held) {
    cards.push({
      kind: 'challenge',
      won: held.won,
      title: held.title,
      periodEnd: held.period_end,
      more: wrap.challenges.length - 1,
    })
  }

  const rows = [{ label: 'Metermacher-Meter', value: `${zahl(wrap.total_mm)} MM` }]
  rows.push({ label: 'Aktivitäten', value: zahl(wrap.activity_count) })
  if (strecke && strecke.km !== null) {
    const dauer = zeit?.minutes ? ` · ${formatDauer(zeit.minutes)}` : ''
    rows.push({ label: 'Längste Einheit', value: `${zahl(strecke.km)} km${dauer}` })
  }
  if (wrap.total_elevation_m > 0) {
    rows.push({ label: 'Höhenmeter', value: `${zahl(wrap.total_elevation_m)} m` })
  }
  if (wrap.achievements_count > 0) {
    rows.push({ label: 'Abzeichen', value: zahl(wrap.achievements_count) })
  }
  if (siege.length > 0) rows.push({ label: 'Challenge-Siege', value: zahl(siege.length) })
  cards.push({ kind: 'ueberblick', label: wrap.label, rows })
  return cards
}
