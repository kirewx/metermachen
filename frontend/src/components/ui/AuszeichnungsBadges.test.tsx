import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import AuszeichnungsBadges from './AuszeichnungsBadges'

const liste = [{ emoji: '🎩', title: 'Hattrick', description: 'Drei Aktivitäten an einem Tag.' }]

it('zeigt Popover mit Titel und Beschreibung beim Klick', () => {
  render(<AuszeichnungsBadges liste={liste} />)
  expect(screen.queryByText('Hattrick')).toBeNull()
  fireEvent.click(screen.getByText('🎩'))
  expect(screen.getByText('Hattrick')).toBeInTheDocument()
  expect(screen.getByText('Drei Aktivitäten an einem Tag.')).toBeInTheDocument()
  fireEvent.click(screen.getByText('🎩'))
  expect(screen.queryByText('Hattrick')).toBeNull()
})

describe('AuszeichnungsBadges Obergrenze', () => {
  it('zeigt höchstens drei Abzeichen', () => {
    const fuenf = ['🥇', '🔥', '⛰️', '🌙', '⚡'].map((emoji, i) => ({
      emoji,
      title: `Titel ${i}`,
      description: '',
    }))
    render(<AuszeichnungsBadges liste={fuenf} />)
    expect(screen.getAllByRole('button')).toHaveLength(3)
    expect(screen.queryByText('🌙')).toBeNull()
  })
})
