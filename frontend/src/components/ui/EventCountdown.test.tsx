import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api, type AppEvent } from '../../api/client'
import EventCountdown from './EventCountdown'

const toast = vi.fn()
vi.mock('../../api/client', () => ({
  api: { currentEvent: vi.fn(), signUpEvent: vi.fn(), withdrawEvent: vi.fn() },
}))
vi.mock('./Toast', () => ({ useToast: () => toast }))

const lauf: AppEvent = {
  id: 1,
  title: 'Stuttgart-Lauf',
  event_date: '2027-05-30',
  url: 'https://example.org/anmeldung',
  visible_from: null,
  team_name: null,
  discount_code: null,
  days_left: 12,
  signups: [],
  signed_up: false,
}

const person = (id: number, name: string) => ({
  user_id: id,
  display_name: name,
  avatar: 'icon:laufen',
})

const angemeldet: AppEvent = { ...lauf, signed_up: true, signups: [person(2, 'Mara')] }

function renderLeiste(event: AppEvent | null) {
  vi.mocked(api.currentEvent).mockResolvedValue(event)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <EventCountdown />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function mockClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
}

beforeEach(() => {
  vi.mocked(api.currentEvent).mockReset()
  vi.mocked(api.signUpEvent).mockReset()
  vi.mocked(api.withdrawEvent).mockReset()
  toast.mockReset()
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
    expect(screen.queryByRole('link', { name: /Anmelden/ })).toBeNull()
  })

  it('rendert ohne Event nichts', async () => {
    const { container } = renderLeiste(null)
    await waitFor(() => expect(api.currentEvent).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })
})

describe('EventCountdown: Team und Rabattcode', () => {
  it('zeigt die Zeile nicht, wenn beides fehlt', async () => {
    renderLeiste(lauf)
    await screen.findByText('12')
    expect(screen.queryByText(/Team:/)).toBeNull()
    expect(screen.queryByText(/Code:/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Kopieren' })).toBeNull()
  })

  it('zeigt nur den Teil, der gesetzt ist', async () => {
    renderLeiste({ ...lauf, team_name: 'MeterMacher' })
    expect(await screen.findByText('MeterMacher')).toBeInTheDocument()
    expect(screen.queryByText(/Code:/)).toBeNull()
  })

  it('zeigt Teamname und Rabattcode und kopiert den Code', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    mockClipboard(writeText)
    renderLeiste({ ...lauf, team_name: 'MeterMacher', discount_code: 'MM27' })
    expect(await screen.findByText('MeterMacher')).toBeInTheDocument()
    expect(screen.getByText('MM27')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Kopieren' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Code kopiert', 'ok'))
    expect(writeText).toHaveBeenCalledWith('MM27')
  })

  it('meldet, wenn das Kopieren nicht geht', async () => {
    mockClipboard(vi.fn().mockRejectedValue(new Error('nein')))
    renderLeiste({ ...lauf, discount_code: 'MM27' })
    fireEvent.click(await screen.findByRole('button', { name: 'Kopieren' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Kopieren nicht möglich'))
  })
})

describe('EventCountdown: Anmeldungen', () => {
  it('zeigt ohne Anmeldungen "Noch niemand dabei"', async () => {
    renderLeiste(lauf)
    expect(await screen.findByText('Noch niemand dabei')).toBeInTheDocument()
  })

  it('zeigt die Angemeldeten mit Ring als Profil-Links und den Zähler', async () => {
    renderLeiste({ ...lauf, signups: [person(1, 'Erik'), person(2, 'Mara')] })
    expect(await screen.findByText('2 dabei')).toBeInTheDocument()
    const erik = screen.getByRole('link', { name: 'Erik, angemeldet' })
    expect(erik).toHaveAttribute('href', '/profil/1')
    expect(erik.querySelector('.ring-accent')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'Mara, angemeldet' })).toBeInTheDocument()
  })

  it('zeigt höchstens acht Avatare und den Rest als +N', async () => {
    const viele = Array.from({ length: 11 }, (_, i) => person(i + 1, `P${i + 1}`))
    renderLeiste({ ...lauf, signups: viele })
    expect(await screen.findByText('11 dabei')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /, angemeldet$/ })).toHaveLength(8)
    expect(screen.getByText('+3')).toBeInTheDocument()
  })

  it('zeigt bei genau acht Anmeldungen kein +N', async () => {
    const acht = Array.from({ length: 8 }, (_, i) => person(i + 1, `P${i + 1}`))
    renderLeiste({ ...lauf, signups: acht })
    await screen.findByText('8 dabei')
    expect(screen.queryByText(/^\+\d/)).toBeNull()
  })

  it('meldet an und klappt danach auf die Countdown-Zeile zusammen', async () => {
    vi.mocked(api.signUpEvent).mockResolvedValue({
      ...angemeldet,
      team_name: 'MeterMacher',
      discount_code: 'MM27',
    })
    renderLeiste({ ...lauf, team_name: 'MeterMacher', discount_code: 'MM27' })
    const knopf = await screen.findByRole('button', { name: 'Ich bin angemeldet' })
    expect(knopf).toHaveAttribute('aria-pressed', 'false')
    // Nothing to fold away before the sign-up.
    expect(screen.queryByRole('button', { name: /Details/ })).toBeNull()
    fireEvent.click(knopf)
    const auf = await screen.findByRole('button', { name: 'Details zeigen' })
    expect(auf).toHaveAttribute('aria-expanded', 'false')
    expect(api.signUpEvent).toHaveBeenCalledWith(1)
    expect(screen.getByText('Tage bis zum Stuttgart-Lauf')).toBeInTheDocument()
    expect(screen.queryByText('MM27')).toBeNull()
    expect(screen.queryByText('1 dabei')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Angemeldet ✓' })).toBeNull()
  })

  it('ist für Angemeldete von Anfang an eingeklappt', async () => {
    renderLeiste({ ...angemeldet, discount_code: 'MM27' })
    expect(await screen.findByText('12')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Details zeigen' })).toBeInTheDocument()
    expect(screen.queryByText('MM27')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('lässt sich wieder auf- und zuklappen', async () => {
    renderLeiste({ ...angemeldet, discount_code: 'MM27' })
    fireEvent.click(await screen.findByRole('button', { name: 'Details zeigen' }))
    const zu = screen.getByRole('button', { name: 'Details ausblenden' })
    expect(zu).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('MM27')).toBeInTheDocument()
    expect(screen.getByText('1 dabei')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Anmelden/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Angemeldet ✓' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    fireEvent.click(zu)
    expect(screen.queryByText('MM27')).toBeNull()
  })

  it('nimmt die Anmeldung zurück und bleibt danach offen', async () => {
    vi.mocked(api.withdrawEvent).mockResolvedValue(lauf)
    renderLeiste(angemeldet)
    fireEvent.click(await screen.findByRole('button', { name: 'Details zeigen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Angemeldet ✓' }))
    expect(await screen.findByRole('button', { name: 'Ich bin angemeldet' })).toBeInTheDocument()
    expect(api.withdrawEvent).toHaveBeenCalledWith(1)
    expect(api.signUpEvent).not.toHaveBeenCalled()
    expect(screen.getByText('Noch niemand dabei')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Details/ })).toBeNull()
  })

  it('klappt nach erneutem Anmelden wieder ein, auch wenn vorher von Hand geöffnet', async () => {
    vi.mocked(api.withdrawEvent).mockResolvedValue(lauf)
    vi.mocked(api.signUpEvent).mockResolvedValue(angemeldet)
    renderLeiste(angemeldet)
    fireEvent.click(await screen.findByRole('button', { name: 'Details zeigen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Angemeldet ✓' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ich bin angemeldet' }))
    expect(await screen.findByRole('button', { name: 'Details zeigen' })).toBeInTheDocument()
    expect(screen.queryByText('1 dabei')).toBeNull()
  })

  it('zeigt einen Fehler der API als Toast und lädt das Event neu', async () => {
    vi.mocked(api.signUpEvent).mockRejectedValue(new Error('Das Event ist vorbei'))
    renderLeiste(lauf)
    fireEvent.click(await screen.findByRole('button', { name: 'Ich bin angemeldet' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Das Event ist vorbei'))
    await waitFor(() => expect(api.currentEvent).toHaveBeenCalledTimes(2))
  })
})
