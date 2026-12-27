"""Season recap (spec 2026-12-27 §5): a person's own positive numbers for a season."""

import json
from datetime import date, datetime, timezone

from sqlmodel import select

from app.models import (
    AchievementUnlock,
    Activity,
    AddOn,
    Challenge,
    FeedEvent,
    FeedReaction,
    Season,
)
from app.services.wrap import compute_wrap
from tests.conftest import login, make_addon, make_category, make_user

TODAY = date(2026, 12, 27)
MILESTONES = [
    {"km": 50.0, "label": "Ärmelkanal", "icon": "fahne"},
    {"km": 500.0, "label": "Halbzeit", "icon": "berg"},
]


def make_season(session, **kw) -> Season:
    daten = (
        dict(
            year=2026,
            goal_km=1000.0,
            start_date=date(2026, 7, 20),
            end_date=date(2027, 5, 16),
            milestones_json=json.dumps(MILESTONES),
        )
        | kw
    )
    season = Season(**daten)
    session.add(season)
    session.commit()
    session.refresh(season)
    return season


def act(session, user, cat, km, tag, minutes=None, hm=None):
    session.add(
        Activity(
            user_id=user.id,
            category_id=cat.id,
            date=tag,
            distance_km=km,
            duration_min=minutes,
            elevation_m=hm,
        )
    )
    session.commit()


def wrap(session, user, season):
    return compute_wrap(session, user, season, today=TODAY)


def test_leere_saison(session):
    user = make_user(session)
    out = wrap(session, user, make_season(session))
    assert out.year == 2026
    assert out.label == "2026/27"
    assert out.total_mm == 0
    assert out.activity_count == 0
    assert out.active_days == 0
    assert out.best_week is None
    assert out.longest_distance is None
    assert out.longest_duration is None
    assert out.categories == []
    assert out.milestones == []
    assert out.challenges == []


def test_summen_tage_und_kategorien(session):
    user = make_user(session)
    season = make_season(session)
    lauf = make_category(session, name="Laufen", factor=4.0)
    rad = make_category(session, name="Rad", factor=1.0, icon="rad")
    act(session, user, lauf, 10, date(2026, 8, 3), hm=120)
    act(session, user, lauf, 5, date(2026, 8, 3))  # same day: one active day
    act(session, user, rad, 30, date(2026, 8, 5), hm=300)
    out = wrap(session, user, season)
    assert out.total_mm == 90.0  # 15 * 4 + 30 * 1
    assert out.total_km == 45.0
    assert out.total_elevation_m == 420.0
    assert out.activity_count == 3
    assert out.active_days == 2
    assert [(c.name, c.mm) for c in out.categories] == [("Laufen", 60.0), ("Rad", 30.0)]


def test_nur_die_eigene_saison_zaehlt(session):
    user = make_user(session)
    andere = make_user(session, username="mara")
    season = make_season(session)
    lauf = make_category(session, name="Laufen", factor=1.0)
    act(session, user, lauf, 10, date(2026, 8, 3))
    act(session, user, lauf, 99, date(2026, 7, 19))  # warm-up, before the season start
    act(session, user, lauf, 99, date(2025, 12, 31))  # earlier year
    act(session, andere, lauf, 99, date(2026, 8, 3))  # someone else
    assert wrap(session, user, season).total_mm == 10.0


def test_handicap_faktor_wie_im_vergleich(session):
    user = make_user(session)
    user.km_factor = 0.5
    session.add(user)
    season = make_season(session)
    lauf = make_category(session, name="Laufen", factor=4.0)
    act(session, user, lauf, 10, date(2026, 8, 3))
    out = wrap(session, user, season)
    assert out.total_mm == 20.0
    assert out.total_km == 10.0


def test_staerkste_woche_montag_bis_sonntag(session):
    user = make_user(session)
    season = make_season(session)
    lauf = make_category(session, name="Laufen", factor=1.0)
    act(session, user, lauf, 10, date(2026, 8, 3))  # Monday
    act(session, user, lauf, 12, date(2026, 8, 9))  # Sunday, same week
    act(session, user, lauf, 20, date(2026, 8, 10))  # Monday, next week
    out = wrap(session, user, season)
    assert out.best_week.start == date(2026, 8, 3)
    assert out.best_week.mm == 22.0


def test_laengste_strecke_und_laengste_zeit(session):
    user = make_user(session)
    season = make_season(session)
    lauf = make_category(session, name="Laufen", factor=4.0)
    rad = make_category(session, name="Rad", factor=1.0, icon="rad")
    wandern = make_category(session, name="Wandern", factor=2.0, icon="wandern")
    act(session, user, lauf, 21, date(2026, 8, 3), minutes=110)
    act(session, user, rad, 84, date(2026, 8, 14), minutes=200)
    act(session, user, wandern, 18, date(2026, 9, 3), minutes=312)
    out = wrap(session, user, season)
    assert (out.longest_distance.km, out.longest_distance.category) == (84.0, "Rad")
    assert out.longest_distance.date == date(2026, 8, 14)
    assert (out.longest_duration.minutes, out.longest_duration.category) == (
        312,
        "Wandern",
    )
    assert out.longest_duration.date == date(2026, 9, 3)


def test_ohne_dauer_keine_laengste_zeit(session):
    user = make_user(session)
    season = make_season(session)
    lauf = make_category(session, name="Laufen", factor=1.0)
    act(session, user, lauf, 10, date(2026, 8, 3))
    act(session, user, lauf, 12, date(2026, 8, 4), minutes=0)
    out = wrap(session, user, season)
    assert out.longest_distance.km == 12.0
    assert out.longest_duration is None


def test_meilensteine_nur_erreichte(session):
    user = make_user(session)
    season = make_season(session)
    lauf = make_category(session, name="Laufen", factor=1.0)
    act(session, user, lauf, 60, date(2026, 8, 3))
    out = wrap(session, user, season)
    assert [(m.km, m.label) for m in out.milestones] == [(50.0, "Ärmelkanal")]


def unlock(session, user, key, wann):
    session.add(AchievementUnlock(user_id=user.id, key=key, unlocked_at=wann))
    session.commit()


def test_abzeichen_der_saison(session):
    user = make_user(session)
    andere = make_user(session, username="mara")
    season = make_season(session)
    utc = timezone.utc
    unlock(session, user, "hattrick", datetime(2026, 8, 1, 12, tzinfo=utc))
    unlock(session, user, "stufe_lauf_bronze", datetime(2026, 9, 1, 12, tzinfo=utc))
    unlock(session, user, "wochenkoenig", datetime(2026, 10, 1, 12, tzinfo=utc))
    unlock(
        session, user, "psychopath", datetime(2026, 6, 1, 12, tzinfo=utc)
    )  # before start
    unlock(session, andere, "kurzstreckenprofi", datetime(2026, 8, 1, 12, tzinfo=utc))
    out = wrap(session, user, season)
    assert out.achievements_count == 3
    assert out.achievement_emojis == ["👑", "🎩"]  # newest first, tiers have no emoji


def make_challenge(session, **kw) -> Challenge:
    daten = (
        dict(
            title="Höhenmeter-Challenge",
            creator_id=1,
            mode="ziel",
            target=100.0,
            metric="mm",
            join_mode="auto",
            period_start=date(2026, 8, 1),
            period_end=date(2026, 8, 14),
            status="beendet",
        )
        | kw
    )
    if "result" in daten:
        daten["result_json"] = json.dumps(daten.pop("result"))
    ch = Challenge(**daten)
    session.add(ch)
    session.commit()
    return ch


def test_challenges_gewonnen_geschafft_nicht_dabei(session):
    user = make_user(session)
    season = make_season(session)
    uid = user.id
    entry = {"user_id": uid, "value": 120.0, "rank": 2, "geschafft": True}
    make_challenge(
        session,
        title="Ziel geschafft",
        result={"entries": [entry], "gewinner_ids": [uid]},
    )
    make_challenge(
        session,
        title="Ausgelost",
        period_end=date(2026, 9, 14),
        result={"entries": [entry], "gewinner_ids": [uid], "sieger": {"user_id": uid}},
    )
    make_challenge(
        session,
        title="Rangliste gewonnen",
        mode="rangliste",
        target=None,
        period_end=date(2026, 10, 14),
        result={"entries": [{**entry, "rank": 1}], "gewinner_ids": [uid]},
    )
    make_challenge(
        session,
        title="Rangliste Platz 2",
        mode="rangliste",
        target=None,
        top_n=3,
        period_end=date(2026, 11, 14),
        result={"entries": [entry], "gewinner_ids": [uid]},
    )
    make_challenge(
        session, title="Nicht dabei", result={"entries": [], "gewinner_ids": [99]}
    )
    make_challenge(
        session,
        title="Läuft noch",
        status="laufend",
        result={"entries": [entry], "gewinner_ids": [uid]},
    )
    make_challenge(
        session,
        title="Vor der Saison",
        period_end=date(2026, 7, 1),
        result={"entries": [entry], "gewinner_ids": [uid]},
    )
    out = wrap(session, user, season)
    assert [(c.title, c.won) for c in out.challenges] == [
        ("Rangliste Platz 2", False),
        ("Rangliste gewonnen", True),
        ("Ausgelost", True),
        ("Ziel geschafft", False),
    ]


def test_gruppen_sieg_zaehlt_fuer_jedes_mitglied(session):
    user = make_user(session)
    season = make_season(session)
    gruppe = {
        "id": 2,
        "name": "Team B",
        "member_ids": [user.id, 7],
        "rank": 1,
        "geschafft": True,
    }
    make_challenge(
        session,
        team_mode=True,
        result={
            "entries": [],
            "groups": [gruppe],
            "gewinner_ids": [user.id, 7],
            "sieger": {"group_id": 2},
        },
    )
    out = wrap(session, user, season)
    assert [(c.title, c.won) for c in out.challenges] == [
        ("Höhenmeter-Challenge", True)
    ]


# --- API -----------------------------------------------------------------


def test_api_ohne_freigabe_nur_fuer_admins(client, session):
    make_season(session)
    make_user(session)
    make_user(session, username="chef", is_admin=True)
    login(client)
    r = client.get("/api/wrap/2026")
    assert r.status_code == 403
    assert r.json()["detail"] == "Der Rückblick ist noch nicht freigegeben."
    login(client, username="chef")
    r = client.get("/api/wrap/2026")
    assert r.status_code == 200
    assert r.json()["label"] == "2026/27"


def test_api_mit_aktivem_addon_fuer_alle(client, session):
    make_season(session)
    make_user(session)
    make_addon(session, key="rueckblick", label="Rückblick", enabled=True)
    login(client)
    assert client.get("/api/wrap/2026").status_code == 200


def test_api_unbekannte_saison_und_ohne_login(client, session):
    assert client.get("/api/wrap/2026").status_code == 401
    make_user(session, is_admin=True)
    login(client)
    assert client.get("/api/wrap/1999").status_code == 404


def wrap_events(session):
    return session.exec(select(FeedEvent).where(FeedEvent.type == "wrap_release")).all()


def test_freigeben_schaltet_addon_und_legt_genau_ein_feed_event_an(client, session):
    make_season(session, year=date.today().year, end_date=None)
    make_user(session, is_admin=True)
    login(client)
    assert client.post("/api/wrap/release").json() == {"released": True}
    addon = session.exec(select(AddOn).where(AddOn.key == "rueckblick")).one()
    assert addon.enabled is True
    assert len(wrap_events(session)) == 1
    assert client.post("/api/wrap/release").json() == {"released": True}
    assert len(wrap_events(session)) == 1


def test_freigabe_zuruecknehmen_entfernt_event_und_reaktionen(client, session):
    make_season(session, year=date.today().year, end_date=None)
    user = make_user(session, is_admin=True)
    login(client)
    client.post("/api/wrap/release")
    ev = wrap_events(session)[0]
    session.add(FeedReaction(event_id=ev.id, user_id=user.id, emoji="🔥"))
    session.commit()
    assert client.delete("/api/wrap/release").json() == {"released": False}
    session.expire_all()
    assert (
        session.exec(select(AddOn).where(AddOn.key == "rueckblick")).one().enabled
        is False
    )
    assert wrap_events(session) == []
    assert session.exec(select(FeedReaction)).all() == []


def test_freigeben_nur_fuer_admins(client, session):
    make_user(session)
    login(client)
    assert client.post("/api/wrap/release").status_code == 403
    assert client.delete("/api/wrap/release").status_code == 403


def test_feed_zeigt_die_freigabe_nur_bei_aktivem_addon(client, session):
    jahr = date.today().year
    make_season(session, year=jahr, end_date=None)
    make_user(session, is_admin=True)
    login(client)
    client.post("/api/wrap/release")
    typen = lambda: [
        e["type"] for e in client.get(f"/api/feed?year={jahr}").json()["events"]
    ]  # noqa: E731
    assert "wrap_release" in typen()
    addon = session.exec(select(AddOn).where(AddOn.key == "rueckblick")).one()
    addon.enabled = False  # switched off in the add-on list, not via "zurücknehmen"
    session.add(addon)
    session.commit()
    assert "wrap_release" not in typen()


def test_neu_punkt_ignoriert_die_freigabe_bei_inaktivem_addon(client, session):
    make_season(session, year=date.today().year, end_date=None)
    make_user(session, is_admin=True)
    login(client)
    client.post("/api/wrap/release")
    assert client.get("/api/feed/unseen").json() == {"has_new": True}
    addon = session.exec(select(AddOn).where(AddOn.key == "rueckblick")).one()
    addon.enabled = False  # the feed hides the announcement now
    session.add(addon)
    session.commit()
    assert client.get("/api/feed/unseen").json() == {"has_new": False}
