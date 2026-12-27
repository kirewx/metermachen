"""Event countdown: a date the whole group looks forward to, with a sign-up
link, the group's team name and discount code, and who says they signed up."""

from datetime import date as date_type

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, or_, select

from ..deps import get_current_user, get_session, require_admin
from ..models import Event, EventSignup, User
from ..schemas import EventCreate, EventOut, EventPatch

router = APIRouter(prefix="/api/events", tags=["events"])

PAST_DATE = "Das Eventdatum liegt in der Vergangenheit"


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
    """The event, if members can mark their sign-up for it right now."""
    today = date_type.today()
    event = session.get(Event, event_id)
    if event is None or (event.visible_from is not None and event.visible_from > today):
        raise HTTPException(status_code=404, detail="Event nicht gefunden")
    if event.event_date < today:
        raise HTTPException(status_code=409, detail="Das Event ist vorbei")
    return event


def _own_signup(session: Session, event_id: int, user_id: int) -> EventSignup | None:
    return session.exec(
        select(EventSignup).where(
            EventSignup.event_id == event_id, EventSignup.user_id == user_id
        )
    ).first()


@router.get("/current", response_model=EventOut | None)
def current_event(
    user: User = Depends(get_current_user), session: Session = Depends(get_session)
):
    """The next event that is already visible and not over yet, else null."""
    today = date_type.today()
    event = session.exec(
        select(Event)
        .where(
            Event.event_date >= today,
            or_(Event.visible_from == None, Event.visible_from <= today),  # noqa: E711
        )
        .order_by(Event.event_date, Event.id)
    ).first()
    return None if event is None else _out(session, event, user)


@router.get("", response_model=list[EventOut])
def list_events(
    admin: User = Depends(require_admin), session: Session = Depends(get_session)
):
    events = session.exec(select(Event).order_by(Event.event_date, Event.id)).all()
    return [_out(session, e, admin) for e in events]


@router.post("", response_model=EventOut, status_code=201)
def create_event(
    data: EventCreate,
    admin: User = Depends(require_admin),
    session: Session = Depends(get_session),
):
    if data.event_date < date_type.today():
        raise HTTPException(status_code=422, detail=PAST_DATE)
    event = Event(**data.model_dump())
    session.add(event)
    session.commit()
    session.refresh(event)
    return _out(session, event, admin)


@router.patch("/{event_id}", response_model=EventOut)
def patch_event(
    event_id: int,
    data: EventPatch,
    admin: User = Depends(require_admin),
    session: Session = Depends(get_session),
):
    event = session.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event nicht gefunden")
    sent = data.model_fields_set
    if data.title is not None:
        event.title = data.title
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
    session.add(event)
    session.commit()
    session.refresh(event)
    return _out(session, event, admin)


@router.delete("/{event_id}", status_code=204, dependencies=[Depends(require_admin)])
def delete_event(event_id: int, session: Session = Depends(get_session)):
    event = session.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event nicht gefunden")
    # SQLite does not enforce the foreign key here, so the sign-ups go explicitly.
    for row in session.exec(
        select(EventSignup).where(EventSignup.event_id == event_id)
    ).all():
        session.delete(row)
    session.delete(event)
    session.commit()


@router.put("/{event_id}/signup", response_model=EventOut)
def sign_up(
    event_id: int,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    """Mark the asking member as signed up. Idempotent."""
    event = _open_event(session, event_id)
    if _own_signup(session, event.id, user.id) is None:
        session.add(EventSignup(event_id=event.id, user_id=user.id))
        try:
            session.commit()
        except IntegrityError:
            # Two taps at once (phone and laptop): the other request wrote the
            # row first, which is the outcome this one wanted too.
            session.rollback()
    return _out(session, event, user)


@router.delete("/{event_id}/signup", response_model=EventOut)
def withdraw_signup(
    event_id: int,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    """Take the asking member's mark back. Idempotent."""
    event = _open_event(session, event_id)
    row = _own_signup(session, event.id, user.id)
    if row is not None:
        session.delete(row)
        session.commit()
    return _out(session, event, user)
