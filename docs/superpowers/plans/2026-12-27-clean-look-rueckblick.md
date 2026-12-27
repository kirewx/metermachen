# Cleaner Look, Abzeichen-Plätze, Event-Countdown und Saison-Rückblick — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Ruhigerer Look, Rennen-Tab ohne seitliches Scrollen, höchstens drei ausgerüstete Abzeichen, Event-Countdown und ein Saison-Rückblick mit Admin-Freigabe.

**Architecture:** Der Look ändert sich zentral über die CSS-Tokens in `index.css`; nur `RaceBahnen` wird neu gebaut. Backend bekommt zwei neue Router (`events`, `wrap`) und einen reinen Service `services/wrap.py`; die Freigabe nutzt das vorhandene Add-on-System (`rueckblick`). Im Frontend ist die Kartenlogik des Rückblicks eine reine Funktion (`buildCards`), getrennt von Darstellung und Ablauf.

**Tech Stack:** FastAPI + SQLModel + SQLite, Pytest · React 19 + TypeScript + Tailwind v4 + TanStack Query, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-27-clean-look-rueckblick-design.md`

**Befehle:** Backend `cd backend && uv run pytest -q` · Frontend `cd frontend && npm test` · `npm run lint` · `npm run build`

---

## Dateien

| Datei | Aufgabe |
|---|---|
| `frontend/src/index.css` | Tokens ohne Glow/Cyan-Rahmen, `.hud-grid` aus |
| `frontend/src/components/comparison/RaceBahnen.tsx` (+ Test) | Neubau: „Dein Stand", Zeilen ohne Mindestbreite |
| `frontend/src/components/comparison/ChallengeRennen.tsx`, `JahresVerlauf.tsx` | nur Glow entfernen |
| `backend/app/services/achievements.py` | `MAX_SHOWCASED`, `showcased_count`, `enforce_showcase_limit`, `_unlock` |
| `backend/app/routers/achievements.py` | `409` beim vierten Abzeichen |
| `backend/app/routers/comparison.py` | Abzeichen nach `unlocked_at` sortiert |
| `backend/app/seed.py` | Add-on `rueckblick`, Aufruf `enforce_showcase_limit` |
| `frontend/src/components/achievements/BadgeSlots.tsx` (+ Test) | Drei Plätze + Raster |
| `frontend/src/components/ui/AuszeichnungsBadges.tsx` | höchstens drei |
| `backend/app/models.py`, `schemas.py` | `Event`, `EventIn/Patch/Out`, `Wrap*`-Schemas |
| `backend/app/routers/events.py` (+ `tests/test_events.py`) | Event-API |
| `frontend/src/components/ui/EventCountdown.tsx` (+ Test) | Leiste im Vergleich |
| `frontend/src/components/admin/EventsAdmin.tsx` | Admin-Abschnitt „Events" |
| `backend/app/services/wrap.py`, `routers/wrap.py` (+ `tests/test_wrap.py`) | Werte + Freigabe |
| `frontend/src/components/wrap/cards.ts` (+ Test) | `buildCards` |
| `frontend/src/components/wrap/WrapCard.tsx`, `WrapViewer.tsx` (+ Test) | Darstellung, Ablauf |
| `frontend/src/pages/Rueckblick.tsx` | Seite `/rueckblick` |
| `frontend/src/components/admin/RueckblickAdmin.tsx` | Vorschau + Freigabe |
| `frontend/src/api/client.ts` | Typen und Methoden |
| `frontend/src/App.tsx`, `pages/Profil.tsx`, `pages/Admin.tsx`, `pages/Vergleich.tsx`, `components/feed/FeedItem.tsx` | Einbindung |

## Verträge (gelten für alle Tasks)

Backend:

```python
# services/achievements.py
MAX_SHOWCASED = 3
def showcased_emoji_unlocks(session, user_id) -> list[AchievementUnlock]   # showcased + hat Emoji, nach unlocked_at
def enforce_showcase_limit(session) -> None                               # je User die 3 neuesten behalten

# models.py
class Event(SQLModel, table=True):
    id: int | None; title: str; event_date: date; url: str | None = None
    visible_from: date | None = None; created_at: datetime

# schemas.py
class EventOut(BaseModel):  id, title, event_date, url, visible_from, days_left: int
class WrapLongest(BaseModel):  category: str; date: date; km: float | None = None; minutes: int | None = None
class WrapWeek(BaseModel):     start: date; mm: float
class WrapCategory(BaseModel): name: str; color: str; mm: float
class WrapMilestone(BaseModel): km: float; label: str
class WrapChallenge(BaseModel): title: str; period_end: date; won: bool
class WrapOut(BaseModel):
    year: int; label: str
    total_mm: float; total_km: float; total_elevation_m: float
    activity_count: int; active_days: int
    best_week: WrapWeek | None
    longest_distance: WrapLongest | None
    longest_duration: WrapLongest | None
    categories: list[WrapCategory]
    achievements_count: int; achievement_emojis: list[str]
    milestones: list[WrapMilestone]
    challenges: list[WrapChallenge]

# services/wrap.py
def compute_wrap(session, user: User, season: Season, today: date | None = None) -> WrapOut
```

Endpunkte: `GET /api/events/current` → `EventOut | null` · `GET/POST /api/events`,
`PATCH/DELETE /api/events/{id}` (Admin) · `GET /api/wrap/{year}` → `WrapOut` ·
`POST/DELETE /api/wrap/release` (Admin) → `{"released": bool}`.

Frontend (`api/client.ts`):

```ts
export type AppEvent = { id: number; title: string; event_date: string; url: string | null; visible_from: string | null; days_left: number }
export type Wrap = { /* Felder wie WrapOut, Daten als string */ }
api.currentEvent(): Promise<AppEvent | null>
api.events(): Promise<AppEvent[]>
api.createEvent(b), api.patchEvent(id, b), api.deleteEvent(id)
api.wrap(year): Promise<Wrap>
api.releaseWrap(): Promise<{released: boolean}>, api.unreleaseWrap()
```

```ts
// components/wrap/cards.ts
export type WrapCardData =
  | { kind: 'saison'; ... } | { kind: 'laengste'; ... } | { kind: 'sportmix'; ... }
  | { kind: 'abzeichen'; ... } | { kind: 'challenge'; ... } | { kind: 'ueberblick'; ... }
export function buildCards(wrap: Wrap, typ: string | null): WrapCardData[]
```

---

### Task 1: Tokens und Glow

**Files:** `frontend/src/index.css`, `components/comparison/ChallengeRennen.tsx`, `components/comparison/JahresVerlauf.tsx`

- [x] `.dark`-Tokens auf die Werte aus Spec §1 setzen; `.hud-grid { display: none }`; `glow-puls` auf dezentes Rahmen-Aufhellen.
- [x] In `ChallengeRennen.tsx` die Zeile `boxShadow: fuehrt ? …` entfernen; in `JahresVerlauf.tsx` das `drop-shadow` entfernen.
- [x] `npm test` grün, commit `style(ui): cleaner look — no glow, hairline borders`.

### Task 2: Rennen-Tab

**Files:** `components/comparison/RaceBahnen.tsx`, `RaceBahnen.test.tsx`

- [x] Tests zuerst (bestehende anpassen): (a) kein Element mit Klasse `overflow-x-auto`/`min-w-[640px]`; (b) mit `me` in den Daten erscheint „Dein Stand", „Platz 2 von 3" und „… MM bis Platz 1"; (c) Führende Person sieht „Vorsprung"; (d) Monatsansicht ohne Meilenstein-Legende; (e) Profil-Link je Zeile bleibt.
- [x] Umsetzen laut Spec §2. `me` kommt über `useQuery({queryKey:['me'], queryFn: api.me})`.
- [x] `npm test -- RaceBahnen` grün, commit `feat(vergleich): Rennen-Tab ohne seitliches Scrollen, Dein Stand`.

### Task 3: Abzeichen-Grenze (Backend)

**Files:** `services/achievements.py`, `routers/achievements.py`, `routers/comparison.py`, `seed.py`, `tests/test_showcase_limit.py`

- [x] Tests: viertes Ausrüsten → 409 mit deutschem Text; Ablegen → 200; `_unlock` bei 3 belegten → `showcased False`; `_unlock` bei 2 belegten → `True`; `enforce_showcase_limit` behält die 3 neuesten; Unlocks ohne Emoji zählen nicht und bleiben unberührt; Vergleich liefert höchstens 3 in `unlocked_at`-Reihenfolge.
- [x] Umsetzen, `seed_all` ruft `enforce_showcase_limit(session)` nach dem Commit auf.
- [x] `uv run pytest -q` grün, commit `feat(achievements): at most three showcased badges`.

### Task 4: Abzeichen-Plätze (Frontend)

**Files:** `components/achievements/BadgeSlots.tsx` (+ Test), `ProfileAchievements.tsx`, `components/ui/AuszeichnungsBadges.tsx` (+ Test)

- [x] Tests: drei Plätze sichtbar, belegte zeigen Emoji+Titel; Klick auf belegten Platz ruft `onToggle` mit dem Achievement; bei drei belegten sind übrige Buttons `disabled` und der Hinweistext steht da; `AuszeichnungsBadges` rendert bei 5 Einträgen nur 3.
- [x] `BadgeSlots({achievements, onToggle})`: Quelle sind Achievements mit `achieved && emoji`; ausgerüstet = `showcased === true`.
- [x] `ProfileAchievements`: bei `own` `BadgeSlots` über der Liste; `toggle.onError` → Toast mit `e.message`.
- [x] Commit `feat(profil): three badge slots`.

### Task 5: Events (Backend)

**Files:** `models.py`, `schemas.py`, `routers/events.py`, `main.py`, `tests/test_events.py`

- [x] Tests: `current` ohne Events → `null`; Event in der Zukunft mit `visible_from` morgen → `null`; sichtbar → `days_left` korrekt; vergangenes Event → `null`; bei zwei sichtbaren das frühere; Admin-CRUD; Nicht-Admin `403` auf POST; URL ohne `http(s)://` → `422`; leere URL → `None`.
- [x] Umsetzen, Router in `main.py` einhängen.
- [x] Commit `feat(events): event countdown API`.

### Task 6: Events (Frontend)

**Files:** `api/client.ts`, `components/ui/EventCountdown.tsx` (+ Test), `components/admin/EventsAdmin.tsx`, `pages/Vergleich.tsx`, `pages/Admin.tsx`

- [x] Tests: „12 Tage bis zum Stuttgart-Lauf"; „1 Tag bis zum …"; `days_left 0` → „Heute: …"; Link „Anmelden" nur mit `url` und mit `rel="noopener noreferrer"`; ohne Event leer.
- [x] Umsetzen; `EventCountdown` oben in `Vergleich` (nicht im Archiv), `EventsAdmin` als `Collapsible` in `Admin`.
- [x] Commit `feat(events): countdown bar and admin section`.

### Task 7: Rückblick (Backend)

**Files:** `schemas.py`, `services/wrap.py`, `routers/wrap.py`, `main.py`, `seed.py`, `tests/test_wrap.py`

- [x] Tests laut Spec §Tests (Summen, Tage, Woche, längste Strecke/Zeit, `null` ohne Dauer, Kategorien, Meilensteine, Unlocks im Zeitraum, Challenges won/geschafft/nicht dabei, 403/Admin/Add-on, Release idempotent, Unrelease entfernt Event).
- [x] `compute_wrap` umsetzen; Aktivitätsauswahl wie `compute_comparison` (Fenster, ab `start_date` wenn gestartet).
- [x] Router + Add-on `rueckblick` in `KNOWN_ADDONS`.
- [x] Commit `feat(wrap): season recap API with admin release`.

### Task 8: Rückblick (Frontend)

**Files:** `api/client.ts`, `components/wrap/cards.ts` (+ Test), `WrapCard.tsx`, `WrapViewer.tsx` (+ Test), `pages/Rueckblick.tsx`, `App.tsx`

- [x] Tests `cards.test.ts`: volle Daten → 6 Karten in Reihenfolge; ohne Challenges → keine Challenge-Karte; ohne `longest_distance` → keine Längste-Karte; `won` → Überschrift SIEGER, sonst GESCHAFFT; mehr als 4 Kategorien → „Weitere"; leere Saison → leere Liste.
- [x] Tests `WrapViewer.test.tsx`: zeigt Karte 1, Klick „Weiter" → Karte 2, „Zurück" → Karte 1, „Schließen" ruft `onClose`, letzte Karte hat „Fertig".
- [x] Umsetzen; Route `/rueckblick` außerhalb von `<Layout>`.
- [x] Commit `feat(wrap): story cards for the season recap`.

### Task 9: Einstiege

**Files:** `pages/Profil.tsx`, `components/feed/FeedItem.tsx`, `components/admin/RueckblickAdmin.tsx`, `pages/Admin.tsx`

- [x] Profil: Knopf „Mein Rückblick" (eigenes Profil; Admin oder Add-on `rueckblick` aktiv).
- [x] Feed: `wrap_release` → „Dein Zwischenstand ist da" + Link.
- [x] Admin: Abschnitt mit Vorschau, Freigeben/Zurücknehmen.
- [x] Tests ergänzen (Profil-Knopf sichtbar/unsichtbar, Feed-Karte), commit `feat(wrap): entry points in profile, feed and admin`.

### Task 10: Abschlussprüfung

- [x] `uv run pytest -q`, `npm test`, `npm run lint`, `npm run build` — alles grün.
- [x] App lokal mit Testdaten starten, Screenshots am Handy-Format: Rennen-Tab, Profil mit Plätzen, Countdown, alle Rückblick-Karten. Auf seitliches Scrollen prüfen (`scrollWidth <= clientWidth`).
- [x] Plan-Häkchen setzen, commit.
