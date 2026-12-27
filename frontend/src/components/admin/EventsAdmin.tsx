import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, type AppEvent } from '../../api/client'
import Button from '../ui/Button'
import Collapsible from '../ui/Collapsible'
import Input from '../ui/Input'
import { useToast } from '../ui/Toast'

const LEER = {
  title: '',
  event_date: '',
  url: '',
  visible_from: '',
  team_name: '',
  discount_code: '',
}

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
  const [form, setForm] = useState(LEER)
  // null: the form creates a new event; otherwise it edits this one. Editing
  // rather than delete-and-recreate keeps the sign-ups.
  const [editId, setEditId] = useState<number | null>(null)
  const [heute] = useState(() => new Date().toISOString().slice(0, 10))
  const zuruecksetzen = () => {
    setForm(LEER)
    setEditId(null)
  }
  const speichern = useMutation({
    mutationFn: () => {
      const body = {
        title: form.title,
        event_date: form.event_date,
        url: form.url || null,
        visible_from: form.visible_from || null,
        team_name: form.team_name || null,
        discount_code: form.discount_code || null,
      }
      return editId == null ? api.createEvent(body) : api.patchEvent(editId, body)
    },
    onSuccess: () => {
      zuruecksetzen()
      refresh()
    },
    onError: (e) => toast(e.message),
  })
  const loeschen = useMutation({
    mutationFn: (id: number) => api.deleteEvent(id),
    onSuccess: (_, id) => {
      if (id === editId) zuruecksetzen()
      refresh()
    },
    onError: (e) => toast(e.message),
  })
  const bearbeiten = (e: AppEvent) => {
    setEditId(e.id)
    setForm({
      title: e.title,
      event_date: e.event_date,
      url: e.url ?? '',
      visible_from: e.visible_from ?? '',
      team_name: e.team_name ?? '',
      discount_code: e.discount_code ?? '',
    })
  }
  const feld = (key: keyof typeof LEER) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [key]: e.target.value }),
  })

  return (
    <Collapsible title="Events">
      <p className="mb-3 text-xs text-ink-mute">
        Countdown oben im Vergleich, zum Beispiel für einen gemeinsamen Lauf. Gezeigt wird das
        nächste Event, sobald „Sichtbar ab“ erreicht ist, bis einschließlich zum Eventtag.
        Teamname und Rabattcode sehen alle eingeloggten Mitglieder.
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
              variant="ghost"
              className="px-2 py-1 text-xs"
              aria-label={`${e.title} bearbeiten`}
              onClick={() => bearbeiten(e)}
            >
              Bearbeiten
            </Button>
            <Button
              variant="danger"
              className="px-2 py-1 text-xs"
              aria-label={`${e.title} löschen`}
              onClick={() => loeschen.mutate(e.id)}
            >
              Löschen
            </Button>
            <p className="w-full text-xs text-ink-mute">
              {e.signups.length} angemeldet
              {e.visible_from ? ` · Sichtbar ab ${datum(e.visible_from)}` : ' · Sofort sichtbar'}
              {e.team_name ? ` · Team ${e.team_name}` : ''}
              {e.discount_code ? ` · Code ${e.discount_code}` : ''}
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
          speichern.mutate()
        }}
      >
        <Input
          label="Titel"
          required
          maxLength={80}
          placeholder="Stuttgart-Lauf"
          {...feld('title')}
        />
        <Input
          label="Datum"
          type="date"
          required
          // A new event cannot lie in the past; an old one stays editable.
          min={editId == null ? heute : undefined}
          {...feld('event_date')}
        />
        <Input
          label="Link zur Anmeldung (optional)"
          type="url"
          placeholder="https://…"
          {...feld('url')}
        />
        <Input label="Sichtbar ab (optional)" type="date" {...feld('visible_from')} />
        <Input label="Teamname (optional)" maxLength={60} {...feld('team_name')} />
        <Input label="Rabattcode (optional)" maxLength={40} {...feld('discount_code')} />
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" disabled={speichern.isPending}>
            {editId == null ? 'Event anlegen' : 'Speichern'}
          </Button>
          {editId != null && (
            <Button type="button" variant="ghost" onClick={zuruecksetzen}>
              Abbrechen
            </Button>
          )}
        </div>
      </form>
    </Collapsible>
  )
}
