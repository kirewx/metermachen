"""Event countdown (spec 2026-12-27 §4): the next visible event, plus admin CRUD."""

from datetime import date, timedelta

from sqlmodel import select

from app.models import Event, EventSignup
from tests.conftest import login, make_user

TODAY = date.today()


def in_days(n: int) -> str:
    return (TODAY + timedelta(days=n)).isoformat()


def admin(client, session):
    make_user(session, username="chef", is_admin=True)
    login(client, username="chef")


def create(client, **kw):
    body = {"title": "Stuttgart-Lauf", "event_date": in_days(30)} | kw
    r = client.post("/api/events", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def past_event(session, **kw) -> Event:
    """POST refuses past dates, so this one goes straight into the database."""
    ev = Event(title="Vorbei", event_date=TODAY - timedelta(days=1), **kw)
    session.add(ev)
    session.commit()
    session.refresh(ev)
    return ev


def test_current_ohne_events_ist_null(client, session):
    make_user(session)
    login(client)
    r = client.get("/api/events/current")
    assert r.status_code == 200
    assert r.json() is None


def test_current_braucht_login(client):
    assert client.get("/api/events/current").status_code == 401


def test_current_liefert_tage_bis_zum_event(client, session):
    admin(client, session)
    create(client, url="https://example.org/anmeldung")
    r = client.get("/api/events/current").json()
    assert r["title"] == "Stuttgart-Lauf"
    assert r["days_left"] == 30
    assert r["url"] == "https://example.org/anmeldung"


def test_current_am_eventtag_null_tage(client, session):
    admin(client, session)
    create(client, event_date=in_days(0))
    assert client.get("/api/events/current").json()["days_left"] == 0


def test_current_versteckt_bis_sichtbar_ab(client, session):
    admin(client, session)
    create(client, visible_from=in_days(1))
    assert client.get("/api/events/current").json() is None
    create(client, title="Sichtbar", event_date=in_days(60), visible_from=in_days(0))
    assert client.get("/api/events/current").json()["title"] == "Sichtbar"


def test_current_ignoriert_vergangene_events(client, session):
    admin(client, session)
    past_event(session)
    assert client.get("/api/events/current").json() is None


def test_current_nimmt_das_naechste_von_mehreren(client, session):
    admin(client, session)
    create(client, title="Später", event_date=in_days(90))
    create(client, title="Bald", event_date=in_days(10))
    assert client.get("/api/events/current").json()["title"] == "Bald"


def test_admin_liste_aendern_loeschen(client, session):
    admin(client, session)
    ev = create(client)
    create(client, title="Früher", event_date=in_days(5))
    assert [e["title"] for e in client.get("/api/events").json()] == [
        "Früher",
        "Stuttgart-Lauf",
    ]
    r = client.patch(f"/api/events/{ev['id']}", json={"title": "33. Lauf", "url": None})
    assert r.status_code == 200
    assert r.json()["title"] == "33. Lauf"
    assert r.json()["event_date"] == in_days(30)
    assert client.delete(f"/api/events/{ev['id']}").status_code == 204
    assert len(client.get("/api/events").json()) == 1
    assert (
        client.patch(f"/api/events/{ev['id']}", json={"title": "x"}).status_code == 404
    )


def test_patch_kann_link_und_sichtbar_ab_leeren(client, session):
    admin(client, session)
    ev = create(client, url="https://example.org", visible_from=in_days(-3))
    r = client.patch(
        f"/api/events/{ev['id']}", json={"url": None, "visible_from": None}
    )
    assert r.json()["url"] is None
    assert r.json()["visible_from"] is None


def test_nur_admins_verwalten(client, session):
    make_user(session)
    login(client)
    body = {"title": "X", "event_date": in_days(3)}
    assert client.post("/api/events", json=body).status_code == 403
    assert client.get("/api/events").status_code == 403
    assert client.delete("/api/events/1").status_code == 403


def test_link_muss_http_sein(client, session):
    admin(client, session)
    for url in ("javascript:alert(1)", "example.org", "ftp://example.org"):
        r = client.post(
            "/api/events", json={"title": "X", "event_date": in_days(3), "url": url}
        )
        assert r.status_code == 422, url


def test_leerer_link_und_leerer_titel(client, session):
    admin(client, session)
    ev = create(client, url="  ")
    assert ev["url"] is None
    r = client.post("/api/events", json={"title": "   ", "event_date": in_days(3)})
    assert r.status_code == 422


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


def test_zwei_anmeldungen_im_selben_moment_bleiben_idempotent(
    client, session, monkeypatch
):
    """Phone and laptop at once: both requests see no row, the second insert
    hits the unique constraint."""
    from app.routers import events as events_router

    admin(client, session)
    ev = create(client)
    signup(client, ev["id"])
    monkeypatch.setattr(events_router, "_own_signup", lambda *args: None)
    r = signup(client, ev["id"])
    assert r.status_code == 200
    assert r.json()["signed_up"] is True
    assert len(r.json()["signups"]) == 1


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
