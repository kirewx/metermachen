import { describe, expect, it } from 'vitest'
import type { Wrap } from '../../api/client'
import { buildCards, formatDauer, formatTag } from './cards'

const voll: Wrap = {
  year: 2026,
  label: '2026/27',
  total_mm: 356.4,
  total_km: 240,
  total_elevation_m: 6240,
  activity_count: 41,
  active_days: 37,
  best_week: { start: '2026-08-03', mm: 48.2 },
  longest_distance: { category: 'Rad', date: '2026-06-14', km: 84, minutes: null },
  longest_duration: { category: 'Wandern', date: '2026-08-03', km: null, minutes: 312 },
  categories: [
    { name: 'Laufen', color: '#e74c3c', mm: 221 },
    { name: 'Rad', color: '#3498db', mm: 96 },
    { name: 'Wandern', color: '#f1c40f', mm: 39.4 },
  ],
  achievements_count: 5,
  achievement_emojis: ['⚡', '🌅'],
  milestones: [{ km: 100, label: 'Erste Hundert' }],
  challenges: [
    { title: 'Septemberziel', period_end: '2026-09-30', won: false },
    { title: 'Höhenmeter-Challenge', period_end: '2026-08-14', won: true },
  ],
}

const leer: Wrap = {
  ...voll,
  total_mm: 0,
  total_km: 0,
  total_elevation_m: 0,
  activity_count: 0,
  active_days: 0,
  best_week: null,
  longest_distance: null,
  longest_duration: null,
  categories: [],
  achievements_count: 0,
  achievement_emojis: [],
  milestones: [],
  challenges: [],
}

const arten = (w: Wrap, typ: string | null = null) => buildCards(w, typ).map((c) => c.kind)
const karte = <K extends string>(w: Wrap, kind: K, typ: string | null = null) => {
  const c = buildCards(w, typ).find((k) => k.kind === kind)
  if (!c) throw new Error(`Karte ${kind} fehlt`)
  return c as Extract<ReturnType<typeof buildCards>[number], { kind: K }>
}

describe('buildCards', () => {
  it('baut bei vollen Daten sechs Karten in fester Reihenfolge', () => {
    expect(arten(voll)).toEqual([
      'saison',
      'laengste',
      'sportmix',
      'abzeichen',
      'challenge',
      'ueberblick',
    ])
  })

  it('baut ohne Aktivitäten gar keine Karten', () => {
    expect(buildCards(leer, null)).toEqual([])
  })

  it('lässt Karten ohne Daten weg', () => {
    const ohne: Wrap = {
      ...voll,
      challenges: [],
      achievements_count: 0,
      achievement_emojis: [],
      milestones: [],
    }
    expect(arten(ohne)).toEqual(['saison', 'laengste', 'sportmix', 'ueberblick'])
  })

  it('zeigt die Abzeichen-Karte auch nur für Meilensteine', () => {
    const nurMeilenstein: Wrap = { ...voll, achievements_count: 0, achievement_emojis: [] }
    expect(arten(nurMeilenstein)).toContain('abzeichen')
  })

  it('rundet die Saisonzahlen und nennt die stärkste Woche', () => {
    const c = karte(voll, 'saison')
    expect(c.totalMm).toBe(356)
    expect(c.activities).toBe(41)
    expect(c.days).toBe(37)
    expect(c.bestWeekMm).toBe(48)
  })

  it('nennt die längste Zeit nur extra, wenn es eine andere Aktivität war', () => {
    expect(karte(voll, 'laengste').andereZeit).toEqual({ category: 'Wandern', date: '2026-08-03' })
    const gleiche: Wrap = {
      ...voll,
      longest_duration: { category: 'Rad', date: '2026-06-14', km: null, minutes: 200 },
    }
    const c = karte(gleiche, 'laengste')
    expect(c.andereZeit).toBeNull()
    expect(c.minutes).toBe(200)
  })

  it('kommt ohne Dauer aus', () => {
    const c = karte({ ...voll, longest_duration: null }, 'laengste')
    expect(c.minutes).toBeNull()
    expect(c.andereZeit).toBeNull()
  })

  it('fasst mehr als vier Sportarten zu "Weitere" zusammen', () => {
    const viele: Wrap = {
      ...voll,
      categories: ['A', 'B', 'C', 'D', 'E', 'F'].map((name, i) => ({
        name,
        color: '#fff',
        mm: 60 - i * 10,
      })),
    }
    const c = karte(viele, 'sportmix', 'Dauerläufer')
    expect(c.top).toBe('A')
    expect(c.count).toBe(6)
    expect(c.rows.map((r) => r.name)).toEqual(['A', 'B', 'C', 'D', 'Weitere'])
    expect(c.rows[4].mm).toBe(30) // 20 + 10
    expect(c.typ).toBe('Dauerläufer')
  })

  it('stellt einen Sieg vor ein geschafftes Ziel, auch wenn er älter ist', () => {
    const c = karte(voll, 'challenge')
    expect(c.won).toBe(true)
    expect(c.title).toBe('Höhenmeter-Challenge')
    expect(c.more).toBe(1)
  })

  it('sagt ohne Sieg "geschafft" und nimmt die jüngste Challenge', () => {
    const c = karte({ ...voll, challenges: [voll.challenges[0]] }, 'challenge')
    expect(c.won).toBe(false)
    expect(c.title).toBe('Septemberziel')
    expect(c.more).toBe(0)
  })

  it('listet im Überblick nur Zeilen mit Wert', () => {
    const labels = (w: Wrap) => karte(w, 'ueberblick').rows.map((r) => r.label)
    expect(labels(voll)).toEqual([
      'Metermacher-Meter',
      'Aktivitäten',
      'Längste Einheit',
      'Höhenmeter',
      'Abzeichen',
      'Challenge-Siege',
    ])
    const karg: Wrap = {
      ...voll,
      total_elevation_m: 0,
      achievements_count: 0,
      challenges: [voll.challenges[0]],
    }
    expect(labels(karg)).toEqual(['Metermacher-Meter', 'Aktivitäten', 'Längste Einheit'])
    expect(karte(voll, 'ueberblick').rows[2].value).toBe('84 km · 5 h 12 min')
  })
})

describe('Formatierung', () => {
  it('schreibt Dauern in Stunden und Minuten', () => {
    expect(formatDauer(312)).toBe('5 h 12 min')
    expect(formatDauer(120)).toBe('2 h')
    expect(formatDauer(45)).toBe('45 min')
  })

  it('schreibt ein Datum als Tag und Monat', () => {
    expect(formatTag('2026-06-14')).toBe('14. Juni')
  })
})
