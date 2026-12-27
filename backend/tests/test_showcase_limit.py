"""At most three badges are worn next to a name (spec 2026-12-27 §3)."""

from datetime import date, datetime, timedelta, timezone

from sqlmodel import select

from app.models import AchievementUnlock, Season
from app.routers.comparison import compute_comparison
from app.services.achievements import (
    MAX_SHOWCASED,
    _unlock,
    enforce_showcase_limit,
    showcased_emoji_unlocks,
)
from tests.conftest import login, make_addon, make_user

# Keys that carry an emoji, oldest first in the tests below.
EMOJI_KEYS = [
    "hattrick",
    "wochenkoenig",
    "psychopath",
    "langstreckenguru",
    "kurzstreckenprofi",
]
T0 = datetime(2026, 8, 1, 12, 0, tzinfo=timezone.utc)


def unlock(session, user, key, tag=0, showcased=True):
    ul = AchievementUnlock(
        user_id=user.id,
        key=key,
        showcased=showcased,
        unlocked_at=T0 + timedelta(days=tag),
    )
    session.add(ul)
    session.commit()
    return ul


def worn(session, user):
    return [u.key for u in showcased_emoji_unlocks(session, user.id)]


def test_limit_ist_drei():
    assert MAX_SHOWCASED == 3


def test_viertes_abzeichen_wird_abgelehnt(client, session):
    user = make_user(session)
    for i, key in enumerate(EMOJI_KEYS[:3]):
        unlock(session, user, key, tag=i)
    unlock(session, user, EMOJI_KEYS[3], tag=3, showcased=False)
    login(client)
    r = client.patch(f"/api/achievements/{EMOJI_KEYS[3]}", json={"showcased": True})
    assert r.status_code == 409
    assert r.json()["detail"] == "Du kannst höchstens drei Abzeichen ausrüsten."
    assert worn(session, user) == EMOJI_KEYS[:3]


def test_ablegen_und_tauschen_geht(client, session):
    user = make_user(session)
    for i, key in enumerate(EMOJI_KEYS[:3]):
        unlock(session, user, key, tag=i)
    unlock(session, user, EMOJI_KEYS[3], tag=3, showcased=False)
    login(client)
    assert (
        client.patch(
            f"/api/achievements/{EMOJI_KEYS[0]}", json={"showcased": False}
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/achievements/{EMOJI_KEYS[3]}", json={"showcased": True}
        ).status_code
        == 200
    )
    assert worn(session, user) == EMOJI_KEYS[1:4]


def test_bereits_getragenes_erneut_einschalten_ist_kein_fehler(client, session):
    user = make_user(session)
    for i, key in enumerate(EMOJI_KEYS[:3]):
        unlock(session, user, key, tag=i)
    login(client)
    r = client.patch(f"/api/achievements/{EMOJI_KEYS[0]}", json={"showcased": True})
    assert r.status_code == 200


def test_abzeichen_ohne_emoji_zaehlen_nicht(client, session):
    user = make_user(session)
    for i, key in enumerate(EMOJI_KEYS[:2]):
        unlock(session, user, key, tag=i)
    # Tier unlocks have no emoji and default to showcased=True.
    for key in ("stufe_lauf_bronze", "stufe_lauf_silber", "stufe_rad_bronze"):
        unlock(session, user, key)
    unlock(session, user, EMOJI_KEYS[2], tag=2, showcased=False)
    login(client)
    r = client.patch(f"/api/achievements/{EMOJI_KEYS[2]}", json={"showcased": True})
    assert r.status_code == 200


def test_neuer_unlock_wird_nur_bei_freiem_platz_ausgeruestet(session):
    user = make_user(session)
    for i, key in enumerate(EMOJI_KEYS[:2]):
        unlock(session, user, key, tag=i)
    assert _unlock(session, user.id, EMOJI_KEYS[2])
    assert len(worn(session, user)) == 3
    assert _unlock(session, user.id, EMOJI_KEYS[3])
    vierter = session.exec(
        select(AchievementUnlock).where(AchievementUnlock.key == EMOJI_KEYS[3])
    ).one()
    assert vierter.showcased is False
    assert len(worn(session, user)) == 3


def test_bereinigung_behaelt_die_drei_neuesten(session):
    user = make_user(session)
    andere = make_user(session, username="mara")
    for i, key in enumerate(EMOJI_KEYS):
        unlock(session, user, key, tag=i)
    unlock(session, user, "stufe_lauf_bronze")
    unlock(session, andere, EMOJI_KEYS[0])
    enforce_showcase_limit(session)
    assert worn(session, user) == EMOJI_KEYS[2:]
    assert worn(session, andere) == [EMOJI_KEYS[0]]
    stufe = session.exec(
        select(AchievementUnlock).where(AchievementUnlock.key == "stufe_lauf_bronze")
    ).one()
    assert stufe.showcased is True
    # Idempotent: a second run changes nothing.
    enforce_showcase_limit(session)
    assert worn(session, user) == EMOJI_KEYS[2:]


def test_vergleich_liefert_abzeichen_in_freischalt_reihenfolge(session):
    user = make_user(session)
    session.add(Season(year=date.today().year, goal_km=1000.0))
    session.commit()
    # Inserted newest first: the answer must still be oldest first.
    for i, key in reversed(list(enumerate(EMOJI_KEYS[:3]))):
        unlock(session, user, key, tag=i)
    out = compute_comparison(session, date.today().year)
    titel = [a.title for a in out.users[0].auszeichnungen]
    assert len(titel) == 3
    from app.services.achievements import showcase_info

    assert titel == [showcase_info(k)[1] for k in EMOJI_KEYS[:3]]


TOGETHER_KEYS = ["together_first", "together_dream_team", "together_pack"]


def test_together_abzeichen_blockieren_nicht_solange_das_addon_aus_ist(client, session):
    """The profile hides them then, so nobody could take them off to make room."""
    user = make_user(session)
    for i, key in enumerate(TOGETHER_KEYS):
        unlock(session, user, key, tag=i)
    unlock(session, user, EMOJI_KEYS[0], tag=3, showcased=False)
    login(client)
    r = client.patch(f"/api/achievements/{EMOJI_KEYS[0]}", json={"showcased": True})
    assert r.status_code == 200
    assert worn(session, user) == [EMOJI_KEYS[0]]


def test_together_abzeichen_zaehlen_bei_aktivem_addon(client, session):
    make_addon(session, key="together", label="Zusammen", enabled=True)
    user = make_user(session)
    for i, key in enumerate(TOGETHER_KEYS):
        unlock(session, user, key, tag=i)
    unlock(session, user, EMOJI_KEYS[0], tag=3, showcased=False)
    login(client)
    r = client.patch(f"/api/achievements/{EMOJI_KEYS[0]}", json={"showcased": True})
    assert r.status_code == 409
    assert worn(session, user) == TOGETHER_KEYS


def test_vergleich_zeigt_together_abzeichen_nur_bei_aktivem_addon(session):
    from app.services.achievements import showcase_info

    user = make_user(session)
    session.add(Season(year=date.today().year, goal_km=1000.0))
    session.commit()
    unlock(session, user, TOGETHER_KEYS[0], tag=0)
    unlock(session, user, EMOJI_KEYS[0], tag=1)
    titel = lambda: [  # noqa: E731
        a.title
        for a in compute_comparison(session, date.today().year).users[0].auszeichnungen
    ]
    assert titel() == [showcase_info(EMOJI_KEYS[0])[1]]
    make_addon(session, key="together", label="Zusammen", enabled=True)
    assert titel() == [
        showcase_info(TOGETHER_KEYS[0])[1],
        showcase_info(EMOJI_KEYS[0])[1],
    ]
