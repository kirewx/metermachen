import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Achievement } from '../../api/client'
import BadgeSlots from './BadgeSlots'

function badge(key: string, emoji: string | null, over: Partial<Achievement> = {}): Achievement {
  return {
    key,
    title: `Titel ${key}`,
    description: '',
    icon: 'medaille',
    achieved: true,
    progress: 1,
    parts: [],
    hidden: false,
    tier: null,
    discipline: null,
    unlocked_at: '2026-08-01T10:00:00Z',
    emoji,
    showcased: false,
    claimed_by: null,
    ...over,
  }
}

describe('BadgeSlots', () => {
  it('zeigt drei Plätze: belegte mit Emoji und Titel, freie als "Frei"', () => {
    render(
      <BadgeSlots
        achievements={[badge('a', '🎩', { showcased: true }), badge('b', '👑')]}
        onToggle={() => {}}
      />,
    )
    const plaetze = screen.getByRole('list', { name: 'Ausgerüstete Abzeichen' })
    expect(within(plaetze).getAllByRole('listitem')).toHaveLength(3)
    expect(within(plaetze).getByText('Titel a')).toBeInTheDocument()
    expect(within(plaetze).getAllByText('Frei')).toHaveLength(2)
  })

  it('legt ein Abzeichen beim Tippen auf den belegten Platz ab', () => {
    const onToggle = vi.fn()
    const a = badge('a', '🎩', { showcased: true })
    render(<BadgeSlots achievements={[a]} onToggle={onToggle} />)
    const plaetze = screen.getByRole('list', { name: 'Ausgerüstete Abzeichen' })
    fireEvent.click(within(plaetze).getByRole('button', { name: 'Titel a ablegen' }))
    expect(onToggle).toHaveBeenCalledWith(a)
  })

  it('rüstet ein freigeschaltetes Abzeichen aus dem Raster aus', () => {
    const onToggle = vi.fn()
    const b = badge('b', '👑')
    render(<BadgeSlots achievements={[badge('a', '🎩', { showcased: true }), b]} onToggle={onToggle} />)
    fireEvent.click(screen.getByRole('button', { name: 'Titel b ausrüsten' }))
    expect(onToggle).toHaveBeenCalledWith(b)
  })

  it('sperrt weitere Abzeichen, sobald drei ausgerüstet sind', () => {
    const onToggle = vi.fn()
    render(
      <BadgeSlots
        achievements={[
          badge('a', '🎩', { showcased: true }),
          badge('b', '👑', { showcased: true }),
          badge('c', '🔪', { showcased: true }),
          badge('d', '🐇'),
        ]}
        onToggle={onToggle}
      />,
    )
    const vierter = screen.getByRole('button', { name: 'Titel d ausrüsten' })
    expect(vierter).toBeDisabled()
    fireEvent.click(vierter)
    expect(onToggle).not.toHaveBeenCalled()
    expect(screen.getByText('Lege eins ab, um zu tauschen.')).toBeInTheDocument()
  })

  it('führt nur freigeschaltete Abzeichen mit Emoji', () => {
    render(
      <BadgeSlots
        achievements={[
          badge('a', '🎩'),
          badge('stufe', null),
          badge('offen', '🐦', { achieved: false }),
        ]}
        onToggle={() => {}}
      />,
    )
    expect(screen.getByRole('button', { name: 'Titel a ausrüsten' })).toBeInTheDocument()
    expect(screen.queryByText('Titel stufe')).toBeNull()
    expect(screen.queryByText('Titel offen')).toBeNull()
  })

  it('führt kein Abzeichen ohne gespeicherte Freischaltung', () => {
    // Reached by the numbers, but the server has no unlock to switch on or off yet.
    render(
      <BadgeSlots
        achievements={[
          badge('a', '🎩', { showcased: true }),
          badge('club', '⚡', { showcased: null }),
        ]}
        onToggle={() => {}}
      />,
    )
    const plaetze = screen.getByRole('list', { name: 'Ausgerüstete Abzeichen' })
    expect(within(plaetze).getAllByText('Frei')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /Titel club/ })).toBeNull()
  })

  it('rendert nichts, solange kein Abzeichen freigeschaltet ist', () => {
    const { container } = render(<BadgeSlots achievements={[badge('stufe', null)]} onToggle={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })
})
