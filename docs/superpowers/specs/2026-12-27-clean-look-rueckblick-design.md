# Cleaner Look, Abzeichen-Plätze, Event-Countdown und Saison-Rückblick — Design

Stand: 2026-12-27 · Branch `feature/clean-look-rueckblick` · vom Nutzer freigegeben
(Brainstorming mit Screenshots, Mockups unter `.superpowers/brainstorm/2026-12-27-clean-wrapped/`)

## Ziel

Die App wird ruhiger („Neon, aufgeräumt"), der Rennen-Tab funktioniert am Handy ohne
seitliches Scrollen, jede Person rüstet höchstens drei Abzeichen aus, ein Countdown
kündigt ein gemeinsames Event an (erster Fall: Stuttgart-Lauf), und es gibt einen
Saison-Rückblick im Stil eines „Wrapped" — erst als Test für Admins, dann per Knopf
für alle.

Neue technische Bezeichner sind englisch (`wrap`, `event`), UI-Texte deutsch.

## Entscheidungen

| Thema | Entscheidung |
|---|---|
| Stil | Richtung A: Schwarz + Cyan bleiben; Glow, HUD-Raster und Cyan-Rahmen entfallen |
| Umfang Look | Tokens + Bausteine (wirkt überall) und Neubau des Rennen-Tabs; übrige Ansichten später |
| Handy | Kein seitliches Scrollen im Rennen-Tab; senkrechtes Scrollen der Rangliste bleibt |
| Abzeichen | Emoji pur, höchstens 3 ausgerüstet; Darstellung in einem Baustein gekapselt, damit neue Designs später austauschbar sind |
| Rückblick | Bezieht sich auf die Saison, nur Positives, 6 Karten, Karten ohne Daten entfallen |
| Rückblick-Farben | Alle Karten Cyan, Sieger-Karte Gold, Sport-Mix in Kategoriefarben |
| Sichtbarkeit | Zuerst nur Admins; Admin-Knopf „Für alle freigeben" (rücknehmbar) |
| Teilen | „Als Bild teilen" nicht in dieser Version |
| Countdown | Admin pflegt Titel, Datum, Link, „sichtbar ab"; nichts wird vorbefüllt |

## 1 · Cleaner Look (Fundament)

`frontend/src/index.css`, dunkler Modus:

- `--t-surface: #06080a`, `--t-card: #0e1317`
- `--t-line: rgba(255,255,255,.07)` (Haarlinie statt Cyan-Rahmen)
- `--t-ink-soft: #a9c3ca`, `--t-ink-mute: #5e7a83`, `--t-ink-tech: #4a646c`
- `--t-glow` und `--t-glow-strong`: `0 0 0 transparent` (wie im hellen Modus)
- `.hud-grid` rendert nichts mehr (`display: none`); die Klasse bleibt, damit
  bestehende Verwendungen nicht brechen.
- `glow-puls` wird zu einem dezenten Aufhellen des Rahmens (kein 26-px-Glow).

Der helle Modus bleibt unverändert. Akzent Cyan `#00e5ff` bleibt und steht für:
eigene Zeile/eigene Werte, Primäraktion, aktiver Tab.

Bausteine:

- `Card`: unverändert in der API; die Prop `glow` bleibt, hat durch die Tokens
  keine sichtbare Wirkung mehr.
- `Button` primary: kein Glow (über Token), sonst unverändert.
- Fest verdrahtete Glows (`boxShadow: 0 0 14px …`) in `RaceBahnen` entfallen mit
  dem Neubau. `ChallengeRennen` und `JahresVerlauf` verlieren nur den Glow
  (`boxShadow`/`drop-shadow`), ihr Layout bleibt.

## 2 · Rennen-Tab (`RaceBahnen`)

Aufbau von oben nach unten, alles innerhalb der Handybreite:

1. Hinweis „seit letztem Besuch" wie bisher (nur Saisonansicht).
2. **Karte „Dein Stand"** — nur wenn die eingeloggte Person in `data.users` ist:
   große Zahl (MM bzw. km je Umschalter), „Platz X von N", daneben
   „Y MM bis Platz 1" bzw. bei Platz 1 „Y MM Vorsprung" (bei nur einer Person
   oder 0 MM entfällt die zweite Angabe). Darunter ein Balken: Saison = Anteil
   am Saisonziel, Monat = Anteil am Führenden.
3. **Rangliste**: je Person eine Zeile als Grid `Rang | Inhalt | Wert`.
   Inhalt = erste Zeile Avatar (klein) + Name + Abzeichen + ggf. `×Faktor`,
   zweite Zeile der Balken über die volle Inhaltsbreite. Wert rechts,
   `tabular-nums`. Die Zeile bleibt ein Link aufs Profil.
4. Balken: 6 px hoch, Personenfarbe (`userColor`) flächig, ohne Verlauf und
   ohne Glow; die eigene Zeile nutzt Cyan und der Name ist Cyan.
   Meilensteine und Saisonziel bleiben als dünne senkrechte Striche im Balken;
   die Icon-Kopfzeile darüber entfällt, stattdessen eine Legendenzeile unter der
   Liste („Meilensteine: 100 · 250 · … · Ziel 1000"), die umbrechen darf.
5. „Seit letztem Besuch": alter Stand als blasser Balken, Zuwachs animiert,
   `+N` rechts neben dem Namen statt im Balken.

Kein `min-w`, kein `overflow-x-auto`. Die übrigen Ansichten (Verlauf,
Sport-Mix, Höhenmeter, Challenge-Rennen) behalten ihr Layout.

## 3 · Abzeichen mit drei Plätzen

Heute ist `AchievementUnlock.showcased` standardmäßig `True` und unbegrenzt.

Backend:

- Konstante `MAX_SHOWCASED = 3` in `services/achievements.py`.
- Gezählt werden nur Unlocks, die ein Emoji haben (`showcase_info(...)` nicht
  `None`); Unlocks ohne Emoji bleiben unberührt.
- `PATCH /api/achievements/{key}` mit `showcased: true` antwortet `409` mit
  `detail: "Du kannst höchstens drei Abzeichen ausrüsten."`, wenn schon drei
  ausgerüstet sind. Ausschalten geht immer.
- `_unlock(...)`: ein neuer Emoji-Unlock wird nur dann automatisch ausgerüstet,
  wenn danach höchstens drei ausgerüstet sind; sonst `showcased=False`.
- Einmalige Bereinigung beim Start (`enforce_showcase_limit(session)`, aufgerufen
  in `seed_all`): je Person bleiben die drei zuletzt freigeschalteten Emoji-Unlocks
  ausgerüstet, ältere werden abgelegt. Idempotent.
- `compute_comparison` liefert `auszeichnungen` nach `unlocked_at` aufsteigend.

Frontend:

- Neuer Baustein `components/achievements/BadgeSlots.tsx` auf dem eigenen Profil,
  über der Achievements-Liste: drei Plätze (belegt = Emoji + Titel, antippen legt
  ab; frei = gestrichelt, „Frei"), darunter alle freigeschalteten Emoji-Abzeichen
  als antippbares Raster; ausgerüstete sind markiert, bei drei belegten Plätzen
  sind die übrigen gedimmt und der Text „Lege eins ab, um zu tauschen" erscheint.
- Die vorhandenen `ShowcaseToggle`-Knöpfe in den Achievement-Karten bleiben; ein
  `409` wird als Toast gezeigt.
- `AuszeichnungsBadges` zeigt höchstens drei Einträge (Schutz gegen Altdaten) und
  bleibt der einzige Ort, der ein Abzeichen neben einem Namen rendert.

## 4 · Event-Countdown

Modell `Event` (neue Tabelle, entsteht per `create_all`):
`id`, `title: str`, `event_date: date`, `url: str | None`,
`visible_from: date | None`, `created_at`.

API (`routers/events.py`, Prefix `/api/events`):

- `GET /api/events/current` (eingeloggt): das nächste Event mit
  `visible_from <= heute` (oder `visible_from` leer) und `event_date >= heute`,
  sortiert nach `event_date`; sonst `null`. Antwort enthält `days_left`.
- `GET /api/events` (Admin): alle, nach Datum.
- `POST`, `PATCH /{id}`, `DELETE /{id}` (Admin). `url` muss mit `http://` oder
  `https://` beginnen, sonst `422`.

Frontend:

- `components/ui/EventCountdown.tsx`, eingebunden oben in `pages/Vergleich.tsx`
  (über den Ansichts-Tabs): Zahl der Tage, „Tage bis zum {Titel}" (bei 1 „Tag",
  am Eventtag „Heute: {Titel}"), rechts „Anmelden ↗" als externer Link
  (`target="_blank" rel="noopener noreferrer"`), nur wenn `url` gesetzt ist.
  Ohne Event rendert nichts.
- Admin: neuer einklappbarer Abschnitt „Events" mit Liste, Formular
  (Titel, Datum, Link, Sichtbar ab) und Löschen.

Der Stuttgart-Lauf wird nicht vorbefüllt: Der Termin 2027 war bei der Recherche
am 27.12.2026 noch nicht auffindbar. Der Admin trägt Datum und Link ein.

## 5 · Saison-Rückblick (`wrap`)

### Sichtbarkeit

- Neues Add-on `rueckblick` in `KNOWN_ADDONS` (`enabled: False`).
- `GET /api/wrap/{year}` (eingeloggt): erlaubt, wenn die Person Admin ist oder
  das Add-on aktiv ist; sonst `403`.
- `POST /api/wrap/release` (Admin): schaltet das Add-on ein und legt genau ein
  Feed-Event `wrap_release` für die aktuelle Saison an (kein zweites, wenn schon
  eines existiert). `DELETE /api/wrap/release` (Admin): schaltet das Add-on aus
  und entfernt das Feed-Event samt Reaktionen.

### Werte

`services/wrap.py`, Funktion `compute_wrap(session, user, season) -> WrapOut`,
reine Lesefunktion. Aktivitäten = dieselbe Auswahl wie die Saisonwertung im
Vergleich (Season-Fenster; ab `start_date`, sobald die Saison gestartet ist).
MM = `FactorResolver.mm(a) * user.km_factor` wie im Vergleich, damit die Summe
mit dem Rennen-Tab übereinstimmt.

| Feld | Inhalt |
|---|---|
| `year`, `label` | Saisonjahr und Anzeigename der Saison |
| `total_mm`, `total_km`, `total_elevation_m` | Summen |
| `activity_count`, `active_days` | Anzahl Aktivitäten, Anzahl verschiedener Tage |
| `best_week` | `{start: date, mm}` der stärksten Kalenderwoche (Mo–So) oder `null` |
| `longest_distance` | `{km, category, date}` der Aktivität mit den meisten echten km oder `null` |
| `longest_duration` | `{minutes, category, date}` der längsten Aktivität mit Dauer oder `null` |
| `categories` | `[{name, color, mm}]`, absteigend, nur > 0 |
| `achievements_count` | Unlocks der Person mit `unlocked_at` im Zeitraum der Aktivitätsauswahl |
| `achievement_emojis` | Emojis dieser Unlocks, neueste zuerst, höchstens 6 |
| `milestones` | Saison-Meilensteine mit `km <= total_mm`: `[{km, label}]` |
| `challenges` | beendete Challenges, deren Zeitraum im Saisonzeitraum endet und bei denen die Person in `gewinner_ids` steht oder Sieger ist: `[{title, period_end, won}]` |

`won` ist `true`, wenn die Person der eingetragene Sieger ist (`sieger.user_id`,
oder Mitglied der Sieger-Gruppe) oder die Challenge eine Rangliste ist und die
Person eingefroren auf Rang 1 steht. Sonst hat sie das Ziel geschafft (`false`).

Keine Ränge, keine Abstände, keine Vergleiche mit anderen.

### Karten

Route `/rueckblick` (optional `?jahr=`), Seite `pages/Rueckblick.tsx`, außerhalb
des normalen Layouts als Vollbild. Kartenlogik in
`components/wrap/cards.ts` (`buildCards(wrap, typ) -> Card[]`, rein und testbar),
Darstellung in `components/wrap/WrapCard.tsx`, Ablauf in
`components/wrap/WrapViewer.tsx`.

1. **Deine Saison** — immer: `total_mm`, „N Aktivitäten an M Tagen", stärkste
   Woche (Satz entfällt ohne `best_week`).
2. **Längste Einheit** — wenn `longest_distance`: km, Sportart, Datum; Chips
   „Längste Strecke" und (falls vorhanden) „Längste Zeit". Der Zusatzsatz zur
   längsten Zeit erscheint nur, wenn es eine andere Aktivität ist.
3. **Sport-Mix** — wenn mindestens eine Kategorie: Top-Sportart groß, Balken und
   Legende (höchstens 4 Kategorien, Rest als „Weitere"), Chips „Sportarten" und
   „Dein Typ" (aus `bestimmeTyp`, über die vorhandene Vergleichs-Abfrage; ohne
   Daten entfällt der Chip).
4. **Abzeichen & Meilensteine** — wenn `achievements_count > 0` oder
   Meilensteine erreicht: Anzahl, Emojis, erreichte Meilensteine.
5. **Challenge** — wenn `challenges` nicht leer: Gold. Bei mindestens einem
   `won`: „SIEGER" mit dem Titel der jüngsten gewonnenen Challenge, sonst
   „GESCHAFFT" mit der jüngsten geschafften. Weitere als Zeile „+ N weitere".
6. **Auf einen Blick** — immer: Zusammenfassung der vorhandenen Werte, Zeilen
   ohne Wert entfallen. Knopf „Fertig" schließt den Rückblick.

Bedienung: Tippen rechts/links blättert, Pfeiltasten ebenso, „✕" oben rechts und
„Fertig" führen zum eigenen Profil. Fortschrittssegmente oben zeigen die Zahl
der tatsächlich vorhandenen Karten. Ohne jede Aktivität zeigt die Seite statt
Karten den Hinweis „Noch keine Aktivitäten in dieser Saison." mit Link zurück.

Die Karten haben feste eigene Farben (dunkler Verlauf, Cyan bzw. Gold) und sind
vom hellen/dunklen Modus unabhängig.

### Einstiege

- Eigenes Profil: Knopf „Mein Rückblick", sichtbar für Admins immer, für alle
  anderen bei aktivem Add-on.
- Feed: Event `wrap_release` als Karte „Dein Zwischenstand ist da" mit Link
  „Rückblick ansehen".
- Admin: Abschnitt „Saison-Rückblick" mit „Vorschau öffnen" und
  „Für alle freigeben" bzw. „Freigabe zurücknehmen" (zeigt den aktuellen Zustand).

## Fehlerbehandlung

- `403` beim Rückblick: Seite zeigt „Der Rückblick ist noch nicht freigegeben."
- `404` (keine Saison): Fehlermeldung der API wie auf den anderen Seiten.
- Abzeichen-`409`: Toast mit dem Text der API.
- Event-Formular: API-Fehler als Toast, wie im übrigen Admin-Bereich.

## Tests

Backend (Pytest):

- `test_wrap.py`: Summen, aktive Tage, stärkste Woche, längste Strecke/Zeit,
  fehlende Dauer → `null`, Kategorien, Meilensteine, Unlocks im Zeitraum,
  Challenges (gewonnen / geschafft / nicht dabei), `403` ohne Freigabe, Admin
  darf immer, Release legt genau ein Feed-Event an und nimmt es zurück.
- `test_achievement_unlocks.py` / neu: viertes Abzeichen → `409`, Ablegen geht,
  neuer Unlock bei drei belegten Plätzen → nicht ausgerüstet, Bereinigung
  behält die drei neuesten, Unlocks ohne Emoji zählen nicht.
- `test_events.py`: `current` beachtet `visible_from` und Datum, `days_left`,
  Admin-CRUD, Nicht-Admin `403`, ungültige URL `422`.

Frontend (Vitest/RTL):

- `RaceBahnen.test.tsx` angepasst: kein Scroll-Container, „Dein Stand" mit
  Platz und Abstand, eigene Zeile markiert, Monatsansicht ohne Meilensteine.
- `cards.test.ts`: Karten entfallen ohne Daten, Reihenfolge, Sieger vs. geschafft.
- `WrapViewer.test.tsx`: Blättern, Fortschritt, Schließen.
- `BadgeSlots.test.tsx`: drei Plätze, Ablegen, Sperre bei vollen Plätzen.
- `EventCountdown.test.tsx`: Tage/Tag/Heute, Link nur mit URL, nichts ohne Event.

## Nicht in diesem Branch

- Neues Layout für Verlauf, Sport-Mix, Höhenmeter, Challenge-Rennen und die
  übrigen Seiten (Feed, Arena, MyMeters, Profil, Admin).
- Neue Abzeichen-Grafiken.
- „Als Bild teilen".
- Rückblick für fremde Profile oder für einzelne Challenges.
- Automatische Freigabe zum Saisonende.
