import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { WrapCardData } from './cards'
import WrapViewer from './WrapViewer'

const cards: WrapCardData[] = [
  { kind: 'saison', label: '2026/27', totalMm: 356, activities: 41, days: 37, bestWeekMm: 48 },
  { kind: 'abzeichen', count: 5, emojis: ['⚡'], milestones: ['Erste Hundert'] },
  { kind: 'ueberblick', label: '2026/27', rows: [{ label: 'Aktivitäten', value: '41' }] },
]

function renderViewer(onClose = vi.fn()) {
  render(<WrapViewer cards={cards} name="Rick" onClose={onClose} />)
  return onClose
}

describe('WrapViewer', () => {
  it('beginnt mit der ersten Karte und zeigt den Fortschritt', () => {
    renderViewer()
    expect(screen.getByText('METERMACHER-METER')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '3')
  })

  it('blättert vor und zurück', () => {
    renderViewer()
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))
    expect(screen.getByText('ABZEICHEN FREIGESCHALTET')).toBeInTheDocument()
    expect(screen.queryByText('METERMACHER-METER')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }))
    expect(screen.getByText('METERMACHER-METER')).toBeInTheDocument()
  })

  it('bleibt auf der ersten Karte, wenn man zurück tippt', () => {
    renderViewer()
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }))
    expect(screen.getByText('METERMACHER-METER')).toBeInTheDocument()
  })

  it('blättert mit den Pfeiltasten und schließt mit Escape', () => {
    const onClose = renderViewer()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByText('ABZEICHEN FREIGESCHALTET')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByText('METERMACHER-METER')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('endet auf der letzten Karte mit "Fertig"', () => {
    const onClose = renderViewer()
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))
    expect(screen.getByText('Stark, Rick. Auf die nächste Runde.')).toBeInTheDocument()
    // Tapping on at the end must not close by accident.
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Fertig' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('schließt über das Kreuz', () => {
    const onClose = renderViewer()
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
