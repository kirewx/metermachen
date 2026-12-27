import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, type Wrap } from '../api/client'
import Rueckblick from './Rueckblick'

vi.mock('../api/client', async (original) => ({
  // Keep the real ApiError: the page tells a 403 from other errors by it.
  ...(await original<typeof import('../api/client')>()),
  api: {
    me: vi.fn().mockResolvedValue({
      id: 2, username: 'rick', display_name: 'Rick', avatar: 'icon:laufen', is_admin: false,
    }),
    seasons: vi.fn().mockResolvedValue([
      { id: 1, year: 2026, goal_km: 1000, milestones: [], start_date: '2026-07-20', end_date: '2027-05-16' },
    ]),
    comparison: vi.fn().mockRejectedValue(new Error('kein Vergleich')),
    wrap: vi.fn(),
  },
}))

const wrap: Wrap = {
  year: 2026,
  label: '2026/27',
  total_mm: 356,
  total_km: 240,
  total_elevation_m: 0,
  activity_count: 41,
  active_days: 37,
  best_week: null,
  longest_distance: null,
  longest_duration: null,
  categories: [],
  achievements_count: 0,
  achievement_emojis: [],
  milestones: [],
  challenges: [],
}

function renderSeite(pfad = '/rueckblick') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[pfad]}>
        <Rueckblick />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.mocked(api.wrap).mockReset()
})

describe('Rückblick-Seite', () => {
  it('zeigt die Karten der laufenden Saison, auch ohne Vergleichsdaten', async () => {
    vi.mocked(api.wrap).mockResolvedValue(wrap)
    renderSeite()
    expect(await screen.findByText('METERMACHER-METER')).toBeInTheDocument()
    expect(screen.getByText('356')).toBeInTheDocument()
    expect(api.wrap).toHaveBeenCalledWith(2026)
  })

  it('nimmt die Saison aus der Adresse', async () => {
    vi.mocked(api.wrap).mockResolvedValue({ ...wrap, year: 2025, label: '2025' })
    renderSeite('/rueckblick?jahr=2025')
    await screen.findByText('METERMACHER-METER')
    expect(api.wrap).toHaveBeenCalledWith(2025)
  })

  it('sagt, wenn der Rückblick noch nicht freigegeben ist', async () => {
    vi.mocked(api.wrap).mockRejectedValue(new ApiError(403, 'egal'))
    renderSeite()
    expect(await screen.findByText('Der Rückblick ist noch nicht freigegeben.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Zurück/ })).toHaveAttribute('href', '/profil/2')
  })

  it('sagt, wenn es in der Saison noch nichts zu zeigen gibt', async () => {
    vi.mocked(api.wrap).mockResolvedValue({ ...wrap, total_mm: 0, activity_count: 0, active_days: 0 })
    renderSeite()
    expect(await screen.findByText('Noch keine Aktivitäten in dieser Saison.')).toBeInTheDocument()
  })
})
