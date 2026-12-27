"""Season recap: everyone's own, once an admin has released it."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from ..deps import addon_active, get_current_user, get_session, require_admin
from ..models import Season, User
from ..schemas import WrapOut
from ..services import feed
from ..services.season_window import current_season
from ..services.wrap import (
    RELEASE_EVENT,
    compute_wrap,
    release_addon,
    release_events,
)

router = APIRouter(prefix="/api/wrap", tags=["wrap"])


def released(session: Session) -> bool:
    addon = release_addon(session)
    return addon.id is not None and addon_active(addon, datetime.now(timezone.utc))


@router.get("/{year}", response_model=WrapOut)
def get_wrap(
    year: int,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    # Admins always may: that is the preview before the release.
    if not user.is_admin and not released(session):
        raise HTTPException(
            status_code=403, detail="Der Rückblick ist noch nicht freigegeben."
        )
    season = session.exec(select(Season).where(Season.year == year)).first()
    if season is None:
        raise HTTPException(status_code=404, detail="Kein Jahr konfiguriert")
    return compute_wrap(session, user, season)


@router.post("/release", dependencies=[Depends(require_admin)])
def release(session: Session = Depends(get_session)):
    """Open the recap for everyone and announce it once in the feed."""
    addon = release_addon(session)
    addon.enabled = True
    addon.active_from = None
    addon.active_until = None
    session.add(addon)
    session.commit()
    season = current_season(session)
    if season is not None and not any(
        ev.season_year == season.year for ev in release_events(session)
    ):
        feed._emit(session, type_=RELEASE_EVENT)
    return {"released": True}


@router.delete("/release", dependencies=[Depends(require_admin)])
def unrelease(session: Session = Depends(get_session)):
    """Take the release back: recap for admins only, announcement gone."""
    addon = release_addon(session)
    addon.enabled = False
    session.add(addon)
    for ev in release_events(session):
        feed._delete_event(session, ev)
    session.commit()
    return {"released": False}
