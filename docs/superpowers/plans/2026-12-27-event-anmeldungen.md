# Event: Teamname, Rabattcode und Anmeldungen — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Event-Countdown zeigt Teamname und Rabattcode, Mitglieder markieren sich als angemeldet, und die Anmeldung ist in Leiste, Rangliste und Profil sichtbar.

**Architecture:** `Event` bekommt zwei Textfelder, eine neue Tabelle `EventSignup` hält je Person und Event eine Zeile. Jede Event-Antwort trägt die Liste der Angemeldeten, sodass Leiste, Rangliste und Profil mit einer einzigen Abfrage (`current-event`) auskommen. Der Admin-Abschnitt bekommt ein Bearbeiten über den vorhandenen `PATCH`.

**Tech Stack:** FastAPI, SQLModel, SQLite, Pytest · React, TanStack Query, Tailwind, Vitest/RTL.

Spec: `docs/superpowers/specs/2026-12-27-clean-look-rueckblick-design.md`, Abschnitt 4.

Befehle: Backend-Tests `cd backend && uv run pytest tests/test_events.py -q`, Frontend-Tests `cd frontend && npx vitest run <Datei>`.

## Dateien

| Datei | Änderung |
|---|---|
| `backend/app/models.py` | `Event.team_name`, `Event.discount_code`, neues `EventSignup` |
| `backend/app/schemas.py` | Felder in `EventCreate`/`EventPatch`, `EventSignupOut`, `EventOut` mit `signups`/`signed_up` |
| `backend/app/routers/events.py` | Datumsprüfung, Signup-Endpunkte, Antworten mit Anmeldungen, Aufräumen beim Löschen |
| `backend/app/routers/users.py` | `delete_user` entfernt die Anmeldungen der Person |
| `backend/tests/test_events.py` | neue Tests, ein bestehender Test angepasst |
| `frontend/src/api/client.ts` | Typen und zwei API-Aufrufe |
| `frontend/src/components/ui/useCurrentEvent.ts` | neu: gemeinsame Abfrage `current-event` |
| `frontend/src/components/ui/Avatar.tsx` | Eigenschaft `ring` |
| `frontend/src/components/ui/EventCountdown.tsx` | Zeilen 2 und 3 |
| `frontend/src/components/comparison/RaceBahnen.tsx` | Ring und `aria-label`-Zusatz |
| `frontend/src/pages/Profil.tsx` | Hinweis „Angemeldet: {Titel}" |
| `frontend/src/components/admin/EventsAdmin.tsx` | Felder, Bearbeiten, Anmeldezahl, `min` am Datum |
| Tests daneben | `EventCountdown.test.tsx`, `RaceBahnen.test.tsx`, `Profil.test.tsx`, `Admin.test.tsx` |

---

### Task 1: Backend — Teamname, Rabattcode, Datumsprüfung

**Files:**
- Modify: `backend/app/models.py` (Klasse `Event`)
- Modify: `backend/app/schemas.py` (`EventCreate`, `EventPatch`, `EventOut`)
- Modify: `backend/app/routers/events.py` (`create_event`, `patch_event`)
- Test: `backend/tests/test_events.py`

- [ ] **Step 1: Tests schreiben**

In `backend/tests/test_events.py` den Import erweitern und einen Helfer ergänzen (unter `create`):

```python
from app.models import Event


def past_event(session, **kw) -> Event:
    """POST lehnt vergangene Daten ab, also direkt in die DB."""
    ev = Event(title="Vorbei", event_date=TODAY - timedelta(days=1), **kw)
    session.add(ev)
    session.commit()
    session.refresh(ev)
    return ev
```

`test_current_ignoriert_vergangene_events` ersetzen:

```python
def test_current_ignoriert_vergangene_events(client, session):
    admin(client, session)
    past_event(session)
    assert client.get("/api/events/current").json() is None
```

Neue Tests ans Dateiende:

```python
def test_team_und_rabattcode(client, session):
    admin(client, session)
    ev = create(client, team_name="  MeterMacher ", discount_code=" MM27 ")
    assert ev["team_name"] == "MeterMacher"
    assert ev["discount_code"] == "MM27"
    r = client.patch(f"/api/events/{ev['id']}", json={"title": "Neu"})
    assert r.json()["team_name"] == "MeterMacher"
    r = client.patch(
        f"/api/events/{ev['id']}", json={"team_name": None, "discount_code": "  "}
    )
    assert r.json()["team_name"] is None
    assert r.json()["discount_code"] is None


def test_ohne_team_und_code_sind_beide_null(client, session):
    admin(client, session)
    ev = create(client)
    assert ev["team_name"] is None
    assert ev["discount_code"] is None


def test_vergangenes_datum_wird_abgelehnt(client, session):
    admin(client, session)
    r = client.post("/api/events", json={"title": "X", "event_date": in_days(-1)})
    assert r.status_code == 422
    assert r.json()["detail"] == "Das Eventdatum liegt in der Vergangenheit"
    ev = create(client)
    r = client.patch(f"/api/events/{ev['id']}", json={"event_date": in_days(-1)})
    assert r.status_code == 422


def test_altes_event_bleibt_bearbeitbar(client, session):
    admin(client, session)
    alt = past_event(session)
    r = client.patch(
        f"/api/events/{alt.id}",
        json={"title": "Umbenannt", "event_date": alt.event_date.isoformat()},
    )
    assert r.status_code == 200
    assert r.json()["title"] == "Umbenannt"
```

- [ ] **Step 2: Fehlschlag prüfen**

Run: `cd backend && uv run pytest tests/test_events.py -q`
Expected: die vier neuen Tests schlagen fehl (`KeyError: 'team_name'` bzw. `201 != 422`).

- [ ] **Step 3: Umsetzen**

`backend/app/models.py`, in `Event` nach `visible_from`:

```python
    team_name: str | None = None  # the group's team with the organiser
    discount_code: str | None = None  # shown to every logged-in member
```

`backend/app/schemas.py`, unter `_clean_event_title`:

```python
def _clean_event_text(value: str | None) -> str | None:
    """Team name and discount code: trimmed, empty means none."""
    if value is None or not value.strip():
        return None
    return value.strip()
```

In `EventCreate` und `EventPatch` je ergänzen (Felder nach `visible_from`, Validator nach `_url`):

```python
    team_name: str | None = Field(default=None, max_length=60)
    discount_code: str | None = Field(default=None, max_length=40)

    _text = field_validator("team_name", "discount_code")(_clean_event_text)
```

In `EventOut` die Felder `team_name: str | None` und `discount_code: str | None` nach `visible_from` ergänzen und in `from_event` setzen (`team_name=event.team_name, discount_code=event.discount_code`).

`backend/app/routers/events.py`, oben eine Konstante und in `create_event` vor `Event(**…)`:

```python
PAST_DATE = "Das Eventdatum liegt in der Vergangenheit"
```

```python
    if data.event_date < date_type.today():
        raise HTTPException(status_code=422, detail=PAST_DATE)
```

In `patch_event` den Datums-Zweig ersetzen und die neuen Felder übernehmen:

```python
    if data.event_date is not None and data.event_date != event.event_date:
        # An old event stays editable; only moving a date into the past is refused.
        if data.event_date < date_type.today():
            raise HTTPException(status_code=422, detail=PAST_DATE)
        event.event_date = data.event_date
    if "url" in sent:
        event.url = data.url
    if "visible_from" in sent:
        event.visible_from = data.visible_from
    if "team_name" in sent:
        event.team_name = data.team_name
    if "discount_code" in sent:
        event.discount_code = data.discount_code
```

- [ ] **Step 4: Tests grün**

Run: `cd backend && uv run pytest tests/test_events.py -q`
Expected: alle bestanden.

- [ ] **Step 5: Commit**

```bash
git add backend/app/models.py backend/app/schemas.py backend/app/routers/events.py backend/tests/test_events.py
git commit -m "feat(events): team name, discount code, no past dates"
```

---

### Task 2: Backend — Anmeldungen

**Files:**
- Modify: `backend/app/models.py` (neu `EventSignup`)
- Modify: `backend/app/schemas.py` (`EventSignupOut`, `EventOut`)
- Modify: `backend/app/routers/events.py`
- Modify: `backend/app/routers/users.py` (`delete_user`)
- Test: `backend/tests/test_events.py`

- [ ] **Step 1: Tests schreiben**

Imports in `backend/tests/test_events.py`: `from sqlmodel import select` und `from app.models import Event, EventSignup`. Ans Dateiende:

```python
def signup(client, event_id):
    return client.put(f"/api/events/{event_id}/signup")


def test_anmelden_und_zuruecknehmen(client, session):
    admin(client, session)
    ev = create(client)
    assert ev["signups"] == []
    assert ev["signed_up"] is False
    r = signup(client, ev["id"])
    assert r.status_code == 200
    assert r.json()["signed_up"] is True
    assert [s["display_name"] for s in r.json()["signups"]] == ["Chef"]
    assert len(signup(client, ev["id"]).json()["signups"]) == 1  # idempotent
    r = client.delete(f"/api/events/{ev['id']}/signup")
    assert r.status_code == 200
    assert r.json()["signed_up"] is False
    assert r.json()["signups"] == []
    assert client.delete(f"/api/events/{ev['id']}/signup").status_code == 200


def test_anmeldungen_sehen_alle_in_anmeldereihenfolge(client, session):
    admin(client, session)
    ev = create(client)
    signup(client, ev["id"])
    mara = make_user(session, username="mara")
    login(client, username="mara")
    cur = client.get("/api/events/current").json()
    assert cur["signed_up"] is False
    assert [s["display_name"] for s in cur["signups"]] == ["Chef"]
    signup(client, ev["id"])
    cur = client.get("/api/events/current").json()
    assert cur["signed_up"] is True
    assert cur["signups"][1] == {
        "user_id": mara.id,
        "display_name": "Mara",
        "avatar": "icon:laufen",
    }


def test_deaktivierte_fehlen_in_den_anmeldungen(client, session):
    admin(client, session)
    ev = create(client)
    mara = make_user(session, username="mara")
    session.add(EventSignup(event_id=ev["id"], user_id=mara.id))
    mara.is_active = False
    session.add(mara)
    session.commit()
    assert client.get("/api/events/current").json()["signups"] == []


def test_anmelden_vor_sichtbar_ab_oder_ohne_event_404(client, session):
    admin(client, session)
    ev = create(client, visible_from=in_days(1))
    assert signup(client, ev["id"]).status_code == 404
    assert signup(client, 999).status_code == 404


def test_anmelden_nach_dem_event_409(client, session):
    admin(client, session)
    alt = past_event(session)
    r = signup(client, alt.id)
    assert r.status_code == 409
    assert r.json()["detail"] == "Das Event ist vorbei"
    assert client.delete(f"/api/events/{alt.id}/signup").status_code == 409


def test_anmelden_braucht_login(client):
    assert signup(client, 1).status_code == 401


def test_event_loeschen_entfernt_die_anmeldungen(client, session):
    admin(client, session)
    ev = create(client)
    signup(client, ev["id"])
    assert client.delete(f"/api/events/{ev['id']}").status_code == 204
    assert session.exec(select(EventSignup)).all() == []


def test_user_loeschen_entfernt_seine_anmeldungen(client, session):
    admin(client, session)
    ev = create(client)
    mara = make_user(session, username="mara")
    session.add(EventSignup(event_id=ev["id"], user_id=mara.id))
    session.commit()
    assert client.delete(f"/api/users/{mara.id}").status_code == 204
    assert session.exec(select(EventSignup)).all() == []
```

- [ ] **Step 2: Fehlschlag prüfen**

Run: `cd backend && uv run pytest tests/test_events.py -q`
Expected: `ImportError: cannot import name 'EventSignup'`.

- [ ] **Step 3: Umsetzen**

`backend/app/models.py`, nach `Event`:

```python
class EventSignup(SQLModel, table=True):
    """A member's own word that they signed up with the organiser; the app
    does not check it."""

    __table_args__ = (
        UniqueConstraint("event_id", "user_id", name="uq_event_signup"),
    )

    id: int | None = Field(default=None, primary_key=True)
    event_id: int = Field(foreign_key="event.id", index=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    created_at: datetime = Field(default_factory=utcnow)
```

`backend/app/schemas.py`: `User` in den Import aus `.models` aufnehmen, vor `EventOut`:

```python
class EventSignupOut(BaseModel):
    user_id: int
    display_name: str
    avatar: str
```

`EventOut` vollständig:

```python
class EventOut(BaseModel):
    id: int
    title: str
    event_date: date_type
    url: str | None
    visible_from: date_type | None
    team_name: str | None
    discount_code: str | None
    days_left: int  # negative once the day has passed
    signups: list[EventSignupOut]  # active members, in sign-up order
    signed_up: bool  # whether the asking member is among them

    @classmethod
    def from_event(
        cls, event: Event, today: date_type, signups: list[User], viewer_id: int
    ) -> "EventOut":
        return cls(
            id=event.id,
            title=event.title,
            event_date=event.event_date,
            url=event.url,
            visible_from=event.visible_from,
            team_name=event.team_name,
            discount_code=event.discount_code,
            days_left=(event.event_date - today).days,
            signups=[
                EventSignupOut(user_id=u.id, display_name=u.display_name, avatar=u.avatar)
                for u in signups
            ],
            signed_up=any(u.id == viewer_id for u in signups),
        )
```

`backend/app/routers/events.py`: Import `from ..models import Event, EventSignup, User`. Helfer nach `router = …`:

```python
def _signups(session: Session, event_id: int) -> list[User]:
    return list(
        session.exec(
            select(User)
            .join(EventSignup, EventSignup.user_id == User.id)
            .where(EventSignup.event_id == event_id, User.is_active)
            .order_by(EventSignup.created_at, EventSignup.id)
        ).all()
    )


def _out(session: Session, event: Event, viewer: User) -> EventOut:
    return EventOut.from_event(
        event, date_type.today(), _signups(session, event.id), viewer.id
    )


def _open_event(session: Session, event_id: int) -> Event:
    """The event, if members can sign up for it right now."""
    today = date_type.today()
    event = session.get(Event, event_id)
    if event is None or (event.visible_from is not None and event.visible_from > today):
        raise HTTPException(status_code=404, detail="Event nicht gefunden")
    if event.event_date < today:
        raise HTTPException(status_code=409, detail="Das Event ist vorbei")
    return event
```

Alle Endpunkte geben `_out(session, event, user)` zurück; dafür bekommen sie die Person als Parameter statt `dependencies=[…]`:

- `current_event(user: User = Depends(get_current_user), session…)` → `return None if event is None else _out(session, event, user)`
- `list_events(admin: User = Depends(require_admin), session…)` → `return [_out(session, e, admin) for e in events]`
- `create_event`, `patch_event`: `admin: User = Depends(require_admin)`, Rückgabe `_out(session, event, admin)`
- `delete_event` löscht zuerst die Anmeldungen:

```python
    for row in session.exec(
        select(EventSignup).where(EventSignup.event_id == event_id)
    ).all():
        session.delete(row)
    session.delete(event)
    session.commit()
```

Neue Endpunkte am Dateiende:

```python
def _own_signup(session: Session, event_id: int, user_id: int) -> EventSignup | None:
    return session.exec(
        select(EventSignup).where(
            EventSignup.event_id == event_id, EventSignup.user_id == user_id
        )
    ).first()


@router.put("/{event_id}/signup", response_model=EventOut)
def sign_up(
    event_id: int,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    event = _open_event(session, event_id)
    if _own_signup(session, event.id, user.id) is None:
        session.add(EventSignup(event_id=event.id, user_id=user.id))
        session.commit()
    return _out(session, event, user)


@router.delete("/{event_id}/signup", response_model=EventOut)
def withdraw_signup(
    event_id: int,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    event = _open_event(session, event_id)
    row = _own_signup(session, event.id, user.id)
    if row is not None:
        session.delete(row)
        session.commit()
    return _out(session, event, user)
```

`backend/app/routers/users.py`: `EventSignup` importieren; in `delete_user` vor `session.delete(user)`:

```python
    for row in session.exec(
        select(EventSignup).where(EventSignup.user_id == user.id)
    ).all():
        session.delete(row)
```

- [ ] **Step 4: Tests grün**

Run: `cd backend && uv run pytest -q`
Expected: gesamte Suite bestanden.

- [ ] **Step 5: Commit**

```bash
git add backend
git commit -m "feat(events): members mark themselves as signed up"
```

---

### Task 3: Frontend — Typen, gemeinsame Abfrage, Avatar-Ring

**Files:**
- Modify: `frontend/src/api/client.ts`
- Create: `frontend/src/components/ui/useCurrentEvent.ts`
- Modify: `frontend/src/components/ui/Avatar.tsx`

- [ ] **Step 1: Typen und API**

`client.ts`, `AppEvent`/`AppEventInput` ersetzen:

```ts
export type EventSignup = { user_id: number; display_name: string; avatar: string }
export type AppEvent = {
  id: number
  title: string
  event_date: string
  url: string | null
  visible_from: string | null
  team_name: string | null
  discount_code: string | null
  days_left: number
  signups: EventSignup[]
  signed_up: boolean
}
export type AppEventInput = {
  title: string
  event_date: string
  url?: string | null
  visible_from?: string | null
  team_name?: string | null
  discount_code?: string | null
}
```

Nach `deleteEvent`:

```ts
  signUpEvent: (id: number) => request<AppEvent>(`/api/events/${id}/signup`, { method: 'PUT' }),
  withdrawEvent: (id: number) =>
    request<AppEvent>(`/api/events/${id}/signup`, { method: 'DELETE' }),
```

- [ ] **Step 2: `useCurrentEvent.ts`**

```ts
import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'

export const CURRENT_EVENT_KEY = ['current-event'] as const

/** The event the group counts down to, with who signed up. One query shared by
 * the countdown bar, the ranking and the profile. */
export function useCurrentEvent() {
  return useQuery({
    queryKey: CURRENT_EVENT_KEY,
    queryFn: () => api.currentEvent(),
    staleTime: 5 * 60 * 1000,
  })
}
```

- [ ] **Step 3: Avatar**

```tsx
type Props = { value: string; size?: keyof typeof box; ring?: boolean }

export default function Avatar({ value, size = 'md', ring = false }: Props) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-card ${box[size]} ${
        ring ? 'ring-2 ring-accent ring-offset-2 ring-offset-card' : ''
      }`}
    >
```

- [ ] **Step 4: Typprüfung**

Run: `cd frontend && npx tsc -b`
Expected: Fehler nur in `EventCountdown.test.tsx` (Fixture ohne die neuen Felder) — wird in Task 4 behoben.

---

### Task 4: Frontend — Countdown-Leiste

**Files:**
- Modify: `frontend/src/components/ui/EventCountdown.tsx`
- Test: `frontend/src/components/ui/EventCountdown.test.tsx`

- [ ] **Step 1: Tests**

Mock, Fixture und Render-Helfer ersetzen:

```tsx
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
```

`render` in `<MemoryRouter>` einpacken (Import aus `react-router-dom`), `beforeEach` setzt alle drei API-Mocks und `toast` zurück. `zeigt ohne Link keinen Anmelden-Knopf` prüft künftig `queryByRole('link', { name: /Anmelden/ })`.

Neue Tests:

```tsx
  it('zeigt Team und Code nur, wenn sie gesetzt sind', async () => {
    renderLeiste(lauf)
    await screen.findByText('12')
    expect(screen.queryByText(/Team:/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Kopieren' })).toBeNull()
  })

  it('zeigt Teamname und Rabattcode und kopiert den Code', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    renderLeiste({ ...lauf, team_name: 'MeterMacher', discount_code: 'MM27' })
    expect(await screen.findByText('MeterMacher')).toBeInTheDocument()
    expect(screen.getByText('MM27')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Kopieren' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Code kopiert', 'ok'))
    expect(writeText).toHaveBeenCalledWith('MM27')
  })

  it('meldet, wenn das Kopieren nicht geht', async () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('nein')) },
    })
    renderLeiste({ ...lauf, discount_code: 'MM27' })
    fireEvent.click(await screen.findByRole('button', { name: 'Kopieren' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Kopieren nicht möglich'))
  })

  it('zeigt ohne Anmeldungen "Noch niemand dabei"', async () => {
    renderLeiste(lauf)
    expect(await screen.findByText('Noch niemand dabei')).toBeInTheDocument()
  })

  it('zeigt die Angemeldeten als Profil-Links mit Zähler', async () => {
    renderLeiste({ ...lauf, signups: [person(1, 'Erik'), person(2, 'Mara')] })
    expect(await screen.findByText('2 dabei')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Erik, angemeldet' })).toHaveAttribute(
      'href',
      '/profil/1',
    )
    expect(screen.getByRole('link', { name: 'Mara, angemeldet' })).toBeInTheDocument()
  })

  it('zeigt höchstens acht Avatare und den Rest als +N', async () => {
    const viele = Array.from({ length: 11 }, (_, i) => person(i + 1, `P${i + 1}`))
    renderLeiste({ ...lauf, signups: viele })
    expect(await screen.findByText('11 dabei')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /, angemeldet$/ })).toHaveLength(8)
    expect(screen.getByText('+3')).toBeInTheDocument()
  })

  it('meldet an und zeigt danach den neuen Stand', async () => {
    vi.mocked(api.signUpEvent).mockResolvedValue({
      ...lauf,
      signed_up: true,
      signups: [person(2, 'Mara')],
    })
    renderLeiste(lauf)
    const knopf = await screen.findByRole('button', { name: 'Ich bin angemeldet' })
    expect(knopf).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(knopf)
    const an = await screen.findByRole('button', { name: 'Angemeldet ✓' })
    expect(an).toHaveAttribute('aria-pressed', 'true')
    expect(api.signUpEvent).toHaveBeenCalledWith(1)
    expect(screen.getByText('1 dabei')).toBeInTheDocument()
  })

  it('nimmt die Anmeldung zurück', async () => {
    vi.mocked(api.withdrawEvent).mockResolvedValue(lauf)
    renderLeiste({ ...lauf, signed_up: true, signups: [person(2, 'Mara')] })
    fireEvent.click(await screen.findByRole('button', { name: 'Angemeldet ✓' }))
    expect(await screen.findByRole('button', { name: 'Ich bin angemeldet' })).toBeInTheDocument()
    expect(api.withdrawEvent).toHaveBeenCalledWith(1)
  })

  it('zeigt einen Fehler der API als Toast', async () => {
    vi.mocked(api.signUpEvent).mockRejectedValue(new Error('Das Event ist vorbei'))
    renderLeiste(lauf)
    fireEvent.click(await screen.findByRole('button', { name: 'Ich bin angemeldet' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Das Event ist vorbei'))
  })
```

- [ ] **Step 2: Fehlschlag prüfen**

Run: `cd frontend && npx vitest run src/components/ui/EventCountdown.test.tsx`
Expected: die neuen Tests schlagen fehl (Elemente nicht gefunden).

- [ ] **Step 3: Komponente**

```tsx
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, type AppEvent } from '../../api/client'
import Avatar from './Avatar'
import { useToast } from './Toast'
import { CURRENT_EVENT_KEY, useCurrentEvent } from './useCurrentEvent'

const MAX_AVATARE = 8

// Countdown to the group's next shared date (a city run, say): sign-up link,
// team name and discount code, and who has signed up. Shows nothing while there
// is no visible event.
export default function EventCountdown() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const { data: event } = useCurrentEvent()
  const umschalten = useMutation({
    mutationFn: (e: AppEvent) => (e.signed_up ? api.withdrawEvent(e.id) : api.signUpEvent(e.id)),
    onSuccess: (neu) => {
      queryClient.setQueryData(CURRENT_EVENT_KEY, neu)
      queryClient.invalidateQueries({ queryKey: ['events'] })
    },
    onError: (e) => {
      toast(e.message)
      queryClient.invalidateQueries({ queryKey: CURRENT_EVENT_KEY })
    },
  })
  if (!event) return null

  const heute = event.days_left <= 0
  const anzahl = event.signups.length
  const sichtbar = event.signups.slice(0, MAX_AVATARE)
  const kopieren = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      toast('Code kopiert', 'ok')
    } catch {
      toast('Kopieren nicht möglich')
    }
  }

  return (
    <section
      aria-label="Nächstes Event"
      className="space-y-3 rounded-2xl border border-line bg-card px-4 py-3"
    >
      <div className="flex items-center gap-3">
        {!heute && (
          <span className="font-display text-4xl font-bold leading-none tabular-nums text-accent">
            {event.days_left}
          </span>
        )}
        <span className="min-w-0 flex-1 text-sm font-bold text-ink">
          {heute
            ? `Heute: ${event.title}`
            : `${event.days_left === 1 ? 'Tag' : 'Tage'} bis zum ${event.title}`}
        </span>
        {event.url && (
          <a
            href={event.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-full border border-accent/50 px-3 py-1.5 text-xs font-bold text-accent transition hover:bg-accent/10"
          >
            Anmelden ↗
          </a>
        )}
      </div>

      {(event.team_name || event.discount_code) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-soft">
          {event.team_name && (
            <span>
              Team: <span className="font-bold text-ink">{event.team_name}</span>
            </span>
          )}
          {event.discount_code && (
            <span className="flex items-center gap-2">
              <span>
                Code: <span className="font-mono font-bold text-ink">{event.discount_code}</span>
              </span>
              <button
                type="button"
                onClick={() => kopieren(event.discount_code!)}
                className="rounded-full border border-line px-2 py-0.5 text-xs text-ink-soft transition hover:border-accent hover:text-accent"
              >
                Kopieren
              </button>
            </span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {anzahl > 0 && (
          <ul aria-label="Angemeldet" className="flex items-center gap-2.5 pl-1">
            {sichtbar.map((s) => (
              <li key={s.user_id} className="flex">
                <Link
                  to={`/profil/${s.user_id}`}
                  aria-label={`${s.display_name}, angemeldet`}
                  title={s.display_name}
                  className="flex transition hover:opacity-80"
                >
                  <Avatar value={s.avatar} size="sm" ring />
                </Link>
              </li>
            ))}
            {anzahl > MAX_AVATARE && (
              <li className="font-mono text-xs tabular-nums text-ink-mute">
                +{anzahl - MAX_AVATARE}
              </li>
            )}
          </ul>
        )}
        <span className="text-xs text-ink-mute">
          {anzahl === 0 ? 'Noch niemand dabei' : `${anzahl} dabei`}
        </span>
        <button
          type="button"
          aria-pressed={event.signed_up}
          disabled={umschalten.isPending}
          onClick={() => umschalten.mutate(event)}
          className={`ml-auto shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold transition disabled:opacity-60 ${
            event.signed_up
              ? 'border-accent bg-accent/10 text-accent'
              : 'border-line text-ink-soft hover:border-accent hover:text-accent'
          }`}
        >
          {event.signed_up ? 'Angemeldet ✓' : 'Ich bin angemeldet'}
        </button>
      </div>
    </section>
  )
}
```

- [ ] **Step 4: Tests grün**

Run: `cd frontend && npx vitest run src/components/ui/EventCountdown.test.tsx`
Expected: alle bestanden.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/api/client.ts frontend/src/components/ui
git commit -m "feat(events): team, code and sign-ups on the countdown bar"
```

---

### Task 5: Frontend — Ring in der Rangliste

**Files:**
- Modify: `frontend/src/components/comparison/RaceBahnen.tsx`
- Test: `frontend/src/components/comparison/RaceBahnen.test.tsx`

- [ ] **Step 1: Tests**

Im `vi.mock` ergänzen: `currentEvent: vi.fn().mockResolvedValue(null),`. Neuer Block am Dateiende:

```tsx
describe('RaceBahnen Event-Anmeldung', () => {
  const event = {
    id: 1, title: 'Stuttgart-Lauf', event_date: '2027-05-30', url: null, visible_from: null,
    team_name: null, discount_code: null, days_left: 12, signed_up: false,
    signups: [{ user_id: 2, display_name: 'Mara', avatar: 'icon:rad' }],
  }

  it('gibt Angemeldeten einen Ring und nennt das Event im Label', async () => {
    vi.mocked(api.currentEvent).mockResolvedValue(event)
    renderRace()
    const mara = await screen.findByLabelText('Profil von Mara, angemeldet zum Stuttgart-Lauf')
    expect(mara.querySelector('.ring-accent')).not.toBeNull()
    const erik = screen.getByLabelText('Profil von Erik')
    expect(erik.querySelector('.ring-accent')).toBeNull()
  })

  it('zeigt ohne Event keinen Ring', async () => {
    vi.mocked(api.currentEvent).mockResolvedValue(null)
    const { container } = renderRace()
    await waitFor(() => expect(api.currentEvent).toHaveBeenCalled())
    expect(container.querySelector('.ring-accent')).toBeNull()
  })
})
```

- [ ] **Step 2: Fehlschlag prüfen**

Run: `cd frontend && npx vitest run src/components/comparison/RaceBahnen.test.tsx`
Expected: der erste neue Test schlägt fehl (Label nicht gefunden).

- [ ] **Step 3: Umsetzen**

Import `import { useCurrentEvent } from '../ui/useCurrentEvent'`. In `RaceBahnen` nach der `me`-Abfrage:

```tsx
  const { data: event } = useCurrentEvent()
  const angemeldet = new Set(event?.signups.map((s) => s.user_id))
```

In der Zeile:

```tsx
          const dabei = event != null && angemeldet.has(u.user_id)
```

```tsx
              aria-label={`Profil von ${u.display_name}${dabei ? `, angemeldet zum ${event.title}` : ''}`}
```

```tsx
                  <Avatar value={u.avatar} size="sm" ring={dabei} />
```

- [ ] **Step 4: Tests grün**

Run: `cd frontend && npx vitest run src/components/comparison/RaceBahnen.test.tsx src/pages/Vergleich.test.tsx`
Expected: alle bestanden.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/comparison
git commit -m "feat(events): ring around signed-up members in the ranking"
```

---

### Task 6: Frontend — Hinweis im Profil

**Files:**
- Modify: `frontend/src/pages/Profil.tsx`
- Test: `frontend/src/pages/Profil.test.tsx`

- [ ] **Step 1: Tests**

Im `vi.mock` ergänzen: `currentEvent: vi.fn().mockResolvedValue(null),`. Neuer Block:

```tsx
describe('Profilseite: Event-Anmeldung', () => {
  const event = {
    id: 1, title: 'Stuttgart-Lauf', event_date: '2027-05-30', url: null, visible_from: null,
    team_name: null, discount_code: null, days_left: 12, signed_up: false,
    signups: [{ user_id: 1, display_name: 'Kira', avatar: 'icon:laufen' }],
  }

  it('zeigt bei Angemeldeten den Hinweis mit dem Eventtitel', async () => {
    vi.mocked(api.currentEvent).mockResolvedValue(event)
    renderProfil('/profil/1?jahr=2026')
    expect(await screen.findByText('Angemeldet: Stuttgart-Lauf')).toBeInTheDocument()
  })

  it('zeigt ihn nicht bei Personen, die nicht angemeldet sind', async () => {
    vi.mocked(api.currentEvent).mockResolvedValue(event)
    renderProfil('/profil/2?jahr=2026')
    await screen.findByLabelText('Anzeigename')
    expect(screen.queryByText(/Angemeldet:/)).toBeNull()
  })
})
```

- [ ] **Step 2: Fehlschlag prüfen**

Run: `cd frontend && npx vitest run src/pages/Profil.test.tsx`
Expected: der erste neue Test schlägt fehl.

- [ ] **Step 3: Umsetzen**

Import `import { useCurrentEvent } from '../components/ui/useCurrentEvent'`. Nach der `addons`-Abfrage:

```tsx
  const { data: event } = useCurrentEvent()
```

Nach `const user = …`-Prüfung (bei den übrigen abgeleiteten Werten):

```tsx
  const angemeldet = event?.signups.some((s) => s.user_id === user.user_id) ?? false
```

Im Kopf nach `<p className="text-sm text-ink-soft">{typ.satz}</p>`:

```tsx
            {angemeldet && event && (
              <p className="mt-1.5 inline-block rounded-full border border-accent/50 px-2.5 py-0.5 text-xs font-bold text-accent">
                Angemeldet: {event.title}
              </p>
            )}
```

- [ ] **Step 4: Tests grün**

Run: `cd frontend && npx vitest run src/pages/Profil.test.tsx`
Expected: alle bestanden.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/Profil.tsx frontend/src/pages/Profil.test.tsx
git commit -m "feat(events): profile shows the sign-up"
```

---

### Task 7: Frontend — Admin: Felder, Bearbeiten, Anmeldezahl

**Files:**
- Modify: `frontend/src/components/admin/EventsAdmin.tsx`
- Test: `frontend/src/pages/Admin.test.tsx`

- [ ] **Step 1: Tests**

In `Admin.test.tsx` oben `const createEvent = vi.fn().mockResolvedValue({})` und `const patchEvent = vi.fn().mockResolvedValue({})`; im Mock `events` ersetzen und die Aufrufe ergänzen:

```tsx
    events: vi.fn().mockResolvedValue([
      { id: 5, title: 'Stuttgart-Lauf', event_date: '2027-06-06', url: 'https://example.org',
        visible_from: null, team_name: 'MeterMacher', discount_code: 'MM27', days_left: 161,
        signed_up: false,
        signups: [
          { user_id: 1, display_name: 'Chef', avatar: 'icon:laufen' },
          { user_id: 2, display_name: 'Lisa', avatar: 'icon:rad' },
        ] },
    ]),
    createEvent: (...a: unknown[]) => createEvent(...a),
    patchEvent: (...a: unknown[]) => patchEvent(...a),
    deleteEvent: vi.fn().mockResolvedValue(undefined),
```

`beforeEach` leert beide Mocks. Neuer Block:

```tsx
describe('Admin Events', () => {
  it('zeigt Team, Code und die Zahl der Anmeldungen', async () => {
    renderAdmin()
    const zeile = (await screen.findByText('Stuttgart-Lauf')).closest('div')!
    expect(zeile).toHaveTextContent('2 angemeldet')
    expect(zeile).toHaveTextContent('Team MeterMacher')
    expect(zeile).toHaveTextContent('Code MM27')
  })

  it('legt ein Event mit Teamname und Rabattcode an', async () => {
    renderAdmin()
    await screen.findByText('Stuttgart-Lauf')
    fireEvent.change(screen.getByLabelText('Titel'), { target: { value: 'Silvesterlauf' } })
    fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '2027-12-31' } })
    fireEvent.change(screen.getByLabelText('Teamname (optional)'), { target: { value: 'MM' } })
    fireEvent.change(screen.getByLabelText('Rabattcode (optional)'), { target: { value: 'X1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Event anlegen' }))
    await waitFor(() =>
      expect(createEvent).toHaveBeenCalledWith({
        title: 'Silvesterlauf', event_date: '2027-12-31', url: null, visible_from: null,
        team_name: 'MM', discount_code: 'X1',
      }),
    )
  })

  it('lässt beim Anlegen kein Datum vor heute zu', async () => {
    renderAdmin()
    await screen.findByText('Stuttgart-Lauf')
    expect(screen.getByLabelText('Datum')).toHaveAttribute(
      'min',
      new Date().toISOString().slice(0, 10),
    )
  })

  it('lädt ein Event zum Bearbeiten ins Formular und speichert per PATCH', async () => {
    renderAdmin()
    fireEvent.click(await screen.findByRole('button', { name: 'Stuttgart-Lauf bearbeiten' }))
    expect(screen.getByLabelText('Titel')).toHaveValue('Stuttgart-Lauf')
    expect(screen.getByLabelText('Rabattcode (optional)')).toHaveValue('MM27')
    expect(screen.getByLabelText('Datum')).not.toHaveAttribute('min')
    fireEvent.change(screen.getByLabelText('Rabattcode (optional)'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() =>
      expect(patchEvent).toHaveBeenCalledWith(5, {
        title: 'Stuttgart-Lauf', event_date: '2027-06-06', url: 'https://example.org',
        visible_from: null, team_name: 'MeterMacher', discount_code: null,
      }),
    )
    expect(createEvent).not.toHaveBeenCalled()
  })

  it('bricht das Bearbeiten ab und leert das Formular', async () => {
    renderAdmin()
    fireEvent.click(await screen.findByRole('button', { name: 'Stuttgart-Lauf bearbeiten' }))
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
    expect(screen.getByLabelText('Titel')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Event anlegen' })).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Fehlschlag prüfen**

Run: `cd frontend && npx vitest run src/pages/Admin.test.tsx`
Expected: die neuen Tests schlagen fehl.

- [ ] **Step 3: Umsetzen**

`EventsAdmin.tsx` vollständig:

```tsx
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
  // null = the form creates a new event; otherwise it edits this one.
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
            <p className="w-full truncate text-xs text-ink-mute">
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
        <Input label="Titel" required maxLength={80} placeholder="Stuttgart-Lauf" {...feld('title')} />
        <Input
          label="Datum"
          type="date"
          required
          // An old event stays editable; a new one cannot start in the past.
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
```

- [ ] **Step 4: Tests grün**

Run: `cd frontend && npx vitest run src/pages/Admin.test.tsx`
Expected: alle bestanden.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/admin/EventsAdmin.tsx frontend/src/pages/Admin.test.tsx
git commit -m "feat(events): edit events, team name and discount code in admin"
```

---

### Task 8: Gesamtprüfung

- [ ] **Step 1:** `cd backend && uv run pytest -q` — alles grün.
- [ ] **Step 2:** `cd backend && uvx ruff check .` — keine Befunde.
- [ ] **Step 3:** `cd frontend && npm test` — alles grün.
- [ ] **Step 4:** `cd frontend && npm run lint && npm run build` — ohne Fehler.
- [ ] **Step 5:** Lokale Test-DB neu aufsetzen (Backup über `backend/data/prodtest/meter.db` kopieren, Server neu starten), Event mit Team und Code anlegen, in der Leiste anmelden, Ring in der Rangliste und Hinweis im Profil prüfen.
