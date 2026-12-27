import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api, type AppEvent } from '../../api/client'
import EventCountdown from './EventCountdown'

vi.mock('../../api/client', () => ({ api: { currentEvent: vi.fn() } }))

const lauf: AppEvent = {
  id: 1,
  title: 'Stuttgart-Lauf',
  event_date: '2027-05-30',
  url: 'https://example.org/anmeldung',
  visible_from: null,
  days_left: 12,
}

function renderLeiste(event: AppEvent | null) {
  vi.mocked(api.currentEvent).mockResolvedValue(event)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <EventCountdown />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.mocked(api.currentEvent).mockReset()
})

describe('EventCountdown', () => {
  it('zeigt die Tage bis zum Event', async () => {
    renderLeiste(lauf)
    expect(await screen.findByText('12')).toBeInTheDocument()
    expect(screen.getByText('Tage bis zum Stuttgart-Lauf')).toBeInTheDocument()
  })

  it('nimmt bei einem Tag die Einzahl', async () => {
    renderLeiste({ ...lauf, days_left: 1 })
    expect(await screen.findByText('Tag bis zum Stuttgart-Lauf')).toBeInTheDocument()
  })

  it('sagt am Eventtag "Heute"', async () => {
    renderLeiste({ ...lauf, days_left: 0 })
    expect(await screen.findByText('Heute: Stuttgart-Lauf')).toBeInTheDocument()
    expect(screen.queryByText('0')).toBeNull()
  })

  it('verlinkt die Anmeldung in einem neuen Tab, ohne den Referrer weiterzugeben', async () => {
    renderLeiste(lauf)
    const link = await screen.findByRole('link', { name: /Anmelden/ })
    expect(link).toHaveAttribute('href', 'https://example.org/anmeldung')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('zeigt ohne Link keinen Anmelden-Knopf', async () => {
    renderLeiste({ ...lauf, url: null })
    await screen.findByText('12')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('rendert ohne Event nichts', async () => {
    const { container } = renderLeiste(null)
    await waitFor(() => expect(api.currentEvent).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })
})
