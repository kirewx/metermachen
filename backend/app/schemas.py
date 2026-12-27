import json
from datetime import date as date_type
from datetime import datetime, timezone
from datetime import time as time_type

from pydantic import BaseModel, Field, field_validator

from .models import (
    AddOn,
    Category,
    CategoryElevationChange,
    CategoryFactorChange,
    Event,
    Season,
    User,
)


class Milestone(BaseModel):
    km: float
    label: str
    icon: str = "fahne"


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1)
    factor: float = Field(gt=0)
    color: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    icon: str = "medaille"
    default_km: float = Field(default=10.0, gt=0)
    strava_sport_types: list[str] = []
    counts_elevation: bool | None = None  # None → default_counts_elevation


class CategoryPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1)
    factor: float | None = Field(default=None, gt=0)
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    icon: str | None = None
    default_km: float | None = Field(default=None, gt=0)
    is_active: bool | None = None
    strava_sport_types: list[str] | None = None
    counts_elevation: bool | None = None


class FactorChangeCreate(BaseModel):
    factor: float = Field(gt=0)
    valid_from: date_type


class FactorChangeOut(BaseModel):
    id: int
    factor: float
    valid_from: date_type


class ElevationChangeOut(BaseModel):
    counts_elevation: bool
    valid_from: date_type


class CategoryOut(BaseModel):
    id: int
    name: str
    factor: float  # der HEUTE gültige Faktor (berechnet, nie gespeichert)
    base_factor: float  # Ur-Faktor vor der ältesten Änderung
    color: str
    icon: str
    default_km: float
    is_active: bool
    strava_sport_types: list[str]
    # Höhenmeter: Stand inkl. geplanter Änderung (Admin-Schalter), Ur-Wert
    # vor der ersten Änderung und alle Änderungen (Vorschau je Datum)
    counts_elevation: bool
    base_counts_elevation: bool
    elevation_changes: list[ElevationChangeOut] = []
    pending_changes: list[FactorChangeOut] = []
    history: list[FactorChangeOut] = []

    @classmethod
    def from_category(
        cls, cat: Category, changes: list[CategoryFactorChange] | None = None,
        elevation_changes: list[CategoryElevationChange] | None = None,
    ) -> "CategoryOut":
        changes = sorted(changes or [], key=lambda c: c.valid_from)
        hm = sorted(elevation_changes or [], key=lambda c: c.valid_from)
        heute = date_type.today()
        wirksam = [c for c in changes if c.valid_from <= heute]
        return cls(
            id=cat.id,
            name=cat.name,
            factor=wirksam[-1].factor if wirksam else cat.factor,
            base_factor=cat.factor,
            color=cat.color,
            icon=cat.icon,
            default_km=cat.default_km,
            is_active=cat.is_active,
            strava_sport_types=json.loads(cat.strava_sport_types or "[]"),
            counts_elevation=hm[-1].counts_elevation if hm else cat.counts_elevation,
            base_counts_elevation=cat.counts_elevation,
            elevation_changes=[
                ElevationChangeOut(counts_elevation=c.counts_elevation, valid_from=c.valid_from)
                for c in hm
            ],
            pending_changes=[
                FactorChangeOut(id=c.id, factor=c.factor, valid_from=c.valid_from)
                for c in changes
                if c.valid_from > heute
            ],
            history=[
                FactorChangeOut(id=c.id, factor=c.factor, valid_from=c.valid_from)
                for c in wirksam
            ],
        )


class SeasonCreate(BaseModel):
    year: int = Field(ge=2000, le=2100)
    goal_km: float = Field(gt=0)
    milestones: list[Milestone] = []
    start_date: date_type | None = None
    end_date: date_type | None = None


class SeasonPatch(BaseModel):
    goal_km: float | None = Field(default=None, gt=0)
    milestones: list[Milestone] | None = None
    start_date: date_type | None = None  # None + gesetzt = Startdatum löschen
    end_date: date_type | None = None  # None + gesetzt = Enddatum löschen (Fenster offen)


class SeasonOut(BaseModel):
    id: int
    year: int
    goal_km: float
    milestones: list[Milestone]
    start_date: date_type | None
    end_date: date_type | None

    @classmethod
    def from_season(cls, season: Season) -> "SeasonOut":
        return cls(
            id=season.id,
            year=season.year,
            goal_km=season.goal_km,
            milestones=json.loads(season.milestones_json),
            start_date=season.start_date,
            end_date=season.end_date,
        )


class AddOnCreate(BaseModel):
    key: str = Field(min_length=1, pattern=r"^[a-z0-9_]+$")
    label: str = Field(min_length=1)
    description: str = ""
    enabled: bool = False
    active_from: datetime | None = None
    active_until: datetime | None = None


class AddOnPatch(BaseModel):
    label: str | None = Field(default=None, min_length=1)
    description: str | None = None
    enabled: bool | None = None
    active_from: datetime | None = None  # None + gesetzt = Fenster-Start löschen
    active_until: datetime | None = None


class AddOnOut(BaseModel):
    id: int
    key: str
    label: str
    description: str
    enabled: bool
    active_from: datetime | None
    active_until: datetime | None
    active: bool

    @classmethod
    def from_addon(cls, addon: AddOn) -> "AddOnOut":
        from .deps import addon_active

        return cls(
            id=addon.id,
            key=addon.key,
            label=addon.label,
            description=addon.description,
            enabled=addon.enabled,
            active_from=addon.active_from,
            active_until=addon.active_until,
            active=addon_active(addon, datetime.now(timezone.utc)),
        )


class ActivityCreate(BaseModel):
    category_id: int
    date: date_type
    distance_km: float = Field(gt=0)
    duration_min: int | None = Field(default=None, gt=0)
    start_time: time_type | None = None
    elevation_m: float | None = Field(default=None, ge=0)
    note: str | None = None
    partner_ids: list[int] = []

    @field_validator("date")
    @classmethod
    def not_in_future(cls, v: date_type) -> date_type:
        if v > date_type.today():
            raise ValueError("Datum darf nicht in der Zukunft liegen")
        return v


class ActivityPatch(BaseModel):
    category_id: int | None = None
    date: date_type | None = None
    distance_km: float | None = Field(default=None, gt=0)
    duration_min: int | None = Field(default=None, gt=0)
    start_time: time_type | None = None
    elevation_m: float | None = Field(default=None, ge=0)
    note: str | None = None
    partner_ids: list[int] | None = None

    @field_validator("date")
    @classmethod
    def not_in_future(cls, v: date_type | None) -> date_type | None:
        if v is not None and v > date_type.today():
            raise ValueError("Datum darf nicht in der Zukunft liegen")
        return v


class TogetherPartnerBrief(BaseModel):
    user_id: int
    display_name: str
    avatar: str = ""


class TogetherOut(BaseModel):
    """Together-Badge einer Aktivität (Spec 4.3): nur gefüllt, wenn das
    Add-on aktiv ist. `status == "declined"` nur in der eigenen Liste — dann
    bietet das Badge „Doch dabei“ an (confirm auf `participant_id`)."""

    session_id: int
    participant_id: int
    status: str
    partners: list[TogetherPartnerBrief]
    # Nur eigene Liste: andere, die noch nicht bestätigt haben
    pending: list[TogetherPartnerBrief] = []
    km_together: float


class PartnerActivityBrief(BaseModel):
    category_id: int
    category_name: str
    date: date_type
    duration_min: int | None
    distance_km: float


class ActivityOut(BaseModel):
    id: int
    category_id: int
    date: date_type
    distance_km: float
    duration_min: int | None
    start_time: time_type | None
    elevation_m: float | None
    note: str | None
    scaled_km: float
    edited: bool
    source: str
    strava_url: str | None
    together: TogetherOut | None = None


class CategoryShare(BaseModel):
    category_id: int
    name: str
    color: str
    icon: str
    scaled_km: float
    real_km: float = 0.0


class Segment(BaseModel):
    date: date_type
    category_id: int
    color: str
    scaled_km: float


class CumulativePoint(BaseModel):
    date: date_type
    scaled_km: float
    real_km: float = 0.0
    elevation_m: float = 0.0


class MonthElevation(BaseModel):
    """Höhenmeter eines Kalendermonats, Monat als 'YYYY-MM'."""

    month: str
    meters: float


class Auszeichnung(BaseModel):
    emoji: str
    title: str
    description: str


class ComparisonUser(BaseModel):
    user_id: int
    display_name: str
    avatar: str
    rank: int
    total_scaled_km: float
    total_real_km: float = 0.0
    km_factor: float = 1.0
    emojis: list[str] = []
    auszeichnungen: list[Auszeichnung] = []
    total_elevation_m: float = 0.0
    by_category: list[CategoryShare]
    segments: list[Segment]
    cumulative: list[CumulativePoint]
    elevation_by_month: list[MonthElevation] = []


class ComparisonOut(BaseModel):
    year: int
    goal_km: float
    milestones: list[Milestone]
    users: list[ComparisonUser]
    start_date: date_type | None = None
    phase: str = "challenge"
    month: str | None = None
    months: list[str] = []


class LastSeenEntry(BaseModel):
    user_id: int
    scaled_km: float
    rank: int


class LastSeenOut(BaseModel):
    seen_at: datetime
    entries: list[LastSeenEntry]


class FeedReactionOut(BaseModel):
    emoji: str
    count: int
    mine: bool
    users: list[str]


class FeedEventOut(BaseModel):
    id: int
    type: str
    user_id: int | None
    display_name: str | None
    avatar: str | None
    created_at: datetime
    payload: dict
    reactions: list[FeedReactionOut]


class FeedPage(BaseModel):
    events: list[FeedEventOut]
    next_before: int | None


class FeedReactionIn(BaseModel):
    emoji: str


def _clean_event_url(value: str | None) -> str | None:
    """Empty means no link; anything else must be a plain web address — the
    value ends up in an href."""
    if value is None or not value.strip():
        return None
    value = value.strip()
    if not value.lower().startswith(("http://", "https://")):
        raise ValueError("Der Link muss mit http:// oder https:// beginnen")
    return value


def _clean_event_title(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Titel fehlt")
    return value


def _clean_event_text(value: str | None) -> str | None:
    """Team name and discount code: trimmed, empty means none."""
    if value is None or not value.strip():
        return None
    return value.strip()


class EventCreate(BaseModel):
    title: str = Field(max_length=80)
    event_date: date_type
    url: str | None = Field(default=None, max_length=500)
    visible_from: date_type | None = None
    team_name: str | None = Field(default=None, max_length=60)
    discount_code: str | None = Field(default=None, max_length=40)

    _title = field_validator("title")(_clean_event_title)
    _url = field_validator("url")(_clean_event_url)
    _text = field_validator("team_name", "discount_code")(_clean_event_text)


class EventPatch(BaseModel):
    """Only fields that were sent are changed; url, visible_from, team_name and
    discount_code may be sent as null to clear them."""

    title: str | None = Field(default=None, max_length=80)
    event_date: date_type | None = None
    url: str | None = Field(default=None, max_length=500)
    visible_from: date_type | None = None
    team_name: str | None = Field(default=None, max_length=60)
    discount_code: str | None = Field(default=None, max_length=40)

    @field_validator("title")
    @classmethod
    def _title(cls, value: str | None) -> str | None:
        return None if value is None else _clean_event_title(value)

    _url = field_validator("url")(_clean_event_url)
    _text = field_validator("team_name", "discount_code")(_clean_event_text)


class EventSignupOut(BaseModel):
    user_id: int
    display_name: str
    avatar: str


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
                EventSignupOut(
                    user_id=u.id, display_name=u.display_name, avatar=u.avatar
                )
                for u in signups
            ],
            signed_up=any(u.id == viewer_id for u in signups),
        )


class WrapWeek(BaseModel):
    start: date_type  # Monday
    mm: float


class WrapLongest(BaseModel):
    category: str
    date: date_type
    km: float | None = None
    minutes: int | None = None


class WrapCategory(BaseModel):
    name: str
    color: str
    mm: float


class WrapMilestone(BaseModel):
    km: float
    label: str


class WrapChallenge(BaseModel):
    title: str
    period_end: date_type
    won: bool  # False = reached the goal without being the winner


class WrapOut(BaseModel):
    """Season recap of one person. Only their own, only positive numbers: no
    rank, no gap, no comparison with others."""

    year: int
    label: str
    total_mm: float
    total_km: float
    total_elevation_m: float
    activity_count: int
    active_days: int
    best_week: WrapWeek | None
    longest_distance: WrapLongest | None
    longest_duration: WrapLongest | None
    categories: list[WrapCategory]
    achievements_count: int
    achievement_emojis: list[str]
    milestones: list[WrapMilestone]
    challenges: list[WrapChallenge]
