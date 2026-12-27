"""Event countdown: a date the whole group looks forward to, with a sign-up link."""

from datetime import date as date_type

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, or_, select

from ..deps import get_current_user, get_session, require_admin
from ..models import Event
from ..schemas import EventCreate, EventOut, EventPatch

router = APIRouter(prefix="/api/events", tags=["events"])

PAST_DATE = "Das Eventdatum liegt in der Vergangenheit"


@router.get(
    "/current", response_model=EventOut | None, dependencies=[Depends(get_current_user)]
)
def current_event(session: Session = Depends(get_session)):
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
    return None if event is None else EventOut.from_event(event, today)


@router.get("", response_model=list[EventOut], dependencies=[Depends(require_admin)])
def list_events(session: Session = Depends(get_session)):
    today = date_type.today()
    events = session.exec(select(Event).order_by(Event.event_date, Event.id)).all()
    return [EventOut.from_event(e, today) for e in events]


@router.post(
    "", response_model=EventOut, status_code=201, dependencies=[Depends(require_admin)]
)
def create_event(data: EventCreate, session: Session = Depends(get_session)):
    if data.event_date < date_type.today():
        raise HTTPException(status_code=422, detail=PAST_DATE)
    event = Event(**data.model_dump())
    session.add(event)
    session.commit()
    session.refresh(event)
    return EventOut.from_event(event, date_type.today())


@router.patch(
    "/{event_id}", response_model=EventOut, dependencies=[Depends(require_admin)]
)
def patch_event(
    event_id: int, data: EventPatch, session: Session = Depends(get_session)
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
    return EventOut.from_event(event, date_type.today())


@router.delete("/{event_id}", status_code=204, dependencies=[Depends(require_admin)])
def delete_event(event_id: int, session: Session = Depends(get_session)):
    event = session.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event nicht gefunden")
    session.delete(event)
    session.commit()
