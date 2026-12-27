import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, type AppEvent } from '../../api/client'
import Button from '../ui/Button'
import Collapsible from '../ui/Collapsible'
import Input from '../ui/Input'
import { useToast } from '../ui/Toast'

const LEER = { title: '', event_date: '', url: '', visible_from: '' }

const datum = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })

function status(e: AppEvent): string {
  if (e.days_left < 0) return 'vorbei'
  if (e.days_left === 0) return 'heute'
  return `in ${e.days_left} ${e.days_left === 1 ? 'Tag' : 'Tagen'}`
}

// Admin section for the countdown bar above the comparison: the next event that
// is visible and not over yet is shown to everyone.
export default function EventsAdmin() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const { data: events = [] } = useQuery({ queryKey: ['events'], queryFn: () => api.events() })
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['events'] })
    queryClient.invalidateQueries({ queryKey: ['current-event'] })
  }
  const [neu, setNeu] = useState(LEER)
  const create = useMutation({
    mutationFn: () =>
      api.createEvent({
        title: neu.title,
        event_date: neu.event_date,
        url: neu.url || null,
        visible_from: neu.visible_from || null,
      }),
    onSuccess: () => {
      setNeu(LEER)
      refresh()
    },
    onError: (e) => toast(e.message),
  })
  const loeschen = useMutation({
    mutationFn: (id: number) => api.deleteEvent(id),
    onSuccess: refresh,
    onError: (e) => toast(e.message),
  })

  return (
    <Collapsible title="Events">
      <p className="mb-3 text-xs text-ink-mute">
        Countdown oben im Vergleich, zum Beispiel für einen gemeinsamen Lauf. Gezeigt wird das
        nächste Event, sobald „Sichtbar ab“ erreicht ist, bis einschließlich zum Eventtag.
      </p>
      <div className="space-y-2">
        {events.map((e) => (
          <div
            key={e.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line pb-2 text-sm"
          >
            <span className="min-w-0 flex-1 font-bold text-ink">{e.title}</span>
            <span className="tabular-nums text-ink-soft">{datum(e.event_date)}</span>
            <span className="text-xs text-ink-mute">{status(e)}</span>
            <Button
              variant="danger"
              className="px-2 py-1 text-xs"
              aria-label={`${e.title} löschen`}
              onClick={() => loeschen.mutate(e.id)}
            >
              Löschen
            </Button>
            <p className="w-full truncate text-xs text-ink-mute">
              {e.visible_from ? `Sichtbar ab ${datum(e.visible_from)}` : 'Sofort sichtbar'}
              {e.url ? ` · ${e.url}` : ' · kein Link'}
            </p>
          </div>
        ))}
        {events.length === 0 && <p className="text-sm text-ink-mute">Noch kein Event angelegt.</p>}
      </div>
      <form
        className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2"
        onSubmit={(ev) => {
          ev.preventDefault()
          create.mutate()
        }}
      >
        <Input
          label="Titel"
          required
          maxLength={80}
          placeholder="Stuttgart-Lauf"
          value={neu.title}
          onChange={(e) => setNeu({ ...neu, title: e.target.value })}
        />
        <Input
          label="Datum"
          type="date"
          required
          value={neu.event_date}
          onChange={(e) => setNeu({ ...neu, event_date: e.target.value })}
        />
        <Input
          label="Link zur Anmeldung (optional)"
          type="url"
          placeholder="https://…"
          value={neu.url}
          onChange={(e) => setNeu({ ...neu, url: e.target.value })}
        />
        <Input
          label="Sichtbar ab (optional)"
          type="date"
          value={neu.visible_from}
          onChange={(e) => setNeu({ ...neu, visible_from: e.target.value })}
        />
        <Button type="submit" disabled={create.isPending} className="sm:col-span-2 sm:w-fit">
          Event anlegen
        </Button>
      </form>
    </Collapsible>
  )
}
