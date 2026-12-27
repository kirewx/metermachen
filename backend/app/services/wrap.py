"""Season recap ("Rückblick"): what one person did in a season, read-only.

The activities are the ones the season ranking counts (season window, and from
start_date on once the season has started), and MM are computed like there, so
the total matches the Rennen tab.
"""

import json
from collections import defaultdict
from datetime import date as date_type
from datetime import timedelta, timezone

from sqlmodel import Session, select

from ..models import (
    AchievementUnlock,
    Activity,
    AddOn,
    Category,
    Challenge,
    FeedEvent,
    Season,
    User,
)
from ..schemas import (
    WrapCategory,
    WrapChallenge,
    WrapLongest,
    WrapMilestone,
    WrapOut,
    WrapWeek,
)
from .achievements import achievement_info
from .factors import FactorResolver
from .season_window import season_window

ADDON_KEY = "rueckblick"
RELEASE_EVENT = "wrap_release"
MAX_EMOJIS = 6


def season_label(season: Season) -> str:
    """ "2026" or, for a season running into the next year, "2026/27"."""
    end_year = season.end_date.year if season.end_date else season.year
    if end_year == season.year:
        return str(season.year)
    return f"{season.year}/{str(end_year)[2:]}"


def counted_period(
    season: Season, today: date_type
) -> tuple[date_type, date_type | None]:
    """First and last day that count for the season ranking (end None = open)."""
    first, last = season_window(season)
    if season.start_date is not None and today >= season.start_date:
        first = season.start_date
    return first, last


def _in_period(day: date_type, period: tuple[date_type, date_type | None]) -> bool:
    first, last = period
    return day >= first and (last is None or day <= last)


def _challenge_won(ch: Challenge, result: dict, user_id: int) -> bool:
    """The drawn prize winner (a person or their group), or first place of a ranking."""
    sieger = result.get("sieger", {})
    groups = result.get("groups", [])
    if sieger.get("user_id") == user_id:
        return True
    if sieger.get("group_id") is not None:
        return any(
            g["id"] == sieger["group_id"] and user_id in g["member_ids"] for g in groups
        )
    if ch.mode != "rangliste":
        return False
    if ch.team_mode:
        return any(g.get("rank") == 1 and user_id in g["member_ids"] for g in groups)
    return any(
        e["user_id"] == user_id and e.get("rank") == 1
        for e in result.get("entries", [])
    )


def _challenges(
    session: Session, user_id: int, period: tuple[date_type, date_type | None]
) -> list[WrapChallenge]:
    out = []
    finished = session.exec(
        select(Challenge)
        .where(Challenge.status == "beendet")
        .order_by(Challenge.period_end.desc(), Challenge.id.desc())  # type: ignore[attr-defined]
    ).all()
    for ch in finished:
        if not _in_period(ch.period_end, period):
            continue
        result = json.loads(ch.result_json or "{}")
        won = _challenge_won(ch, result, user_id)
        if won or user_id in result.get("gewinner_ids", []):
            out.append(WrapChallenge(title=ch.title, period_end=ch.period_end, won=won))
    return out


def compute_wrap(
    session: Session, user: User, season: Season, today: date_type | None = None
) -> WrapOut:
    today = today or date_type.today()
    period = counted_period(season, today)
    rows = [
        (a, c)
        for a, c in session.exec(
            select(Activity, Category)
            .join(Category, Activity.category_id == Category.id)
            .where(Activity.user_id == user.id)
            .order_by(Activity.date, Activity.id)
        ).all()
        if _in_period(a.date, period)
    ]

    resolver = FactorResolver.load(session)
    total_mm = total_km = total_hm = 0.0
    per_week: dict[date_type, float] = defaultdict(float)
    per_category: dict[int, float] = defaultdict(float)
    categories: dict[int, Category] = {}
    longest_km: tuple[Activity, Category] | None = None
    longest_min: tuple[Activity, Category] | None = None
    for a, c in rows:
        mm = resolver.mm(a) * user.km_factor
        total_mm += mm
        total_km += a.distance_km
        total_hm += a.elevation_m or 0.0
        per_week[a.date - timedelta(days=a.date.weekday())] += mm
        per_category[c.id] += mm
        categories[c.id] = c
        if longest_km is None or a.distance_km > longest_km[0].distance_km:
            longest_km = (a, c)
        if a.duration_min and (
            longest_min is None or a.duration_min > longest_min[0].duration_min
        ):
            longest_min = (a, c)

    best_week = None
    if per_week:
        start, mm = max(per_week.items(), key=lambda kv: (kv[1], kv[0]))
        best_week = WrapWeek(start=start, mm=round(mm, 1))

    unlocks = [
        ul
        for ul in session.exec(
            select(AchievementUnlock)
            .where(AchievementUnlock.user_id == user.id)
            .order_by(AchievementUnlock.unlocked_at.desc(), AchievementUnlock.id.desc())  # type: ignore[attr-defined]
        ).all()
        if _in_period(_utc_date(ul), period)
    ]
    emojis = []
    for ul in unlocks:
        _titel, emoji, _desc = achievement_info(
            ul.key, json.loads(ul.context_json or "{}")
        )
        if emoji:
            emojis.append(emoji)

    total_mm = round(total_mm, 1)
    return WrapOut(
        year=season.year,
        label=season_label(season),
        total_mm=total_mm,
        total_km=round(total_km, 1),
        total_elevation_m=round(total_hm, 1),
        activity_count=len(rows),
        active_days=len({a.date for a, _ in rows}),
        best_week=best_week,
        longest_distance=(
            WrapLongest(
                category=longest_km[1].name,
                date=longest_km[0].date,
                km=round(longest_km[0].distance_km, 1),
            )
            if longest_km
            else None
        ),
        longest_duration=(
            WrapLongest(
                category=longest_min[1].name,
                date=longest_min[0].date,
                minutes=longest_min[0].duration_min,
            )
            if longest_min
            else None
        ),
        categories=[
            WrapCategory(
                name=categories[cid].name, color=categories[cid].color, mm=round(mm, 1)
            )
            for cid, mm in sorted(per_category.items(), key=lambda kv: -kv[1])
            if mm > 0
        ],
        achievements_count=len(unlocks),
        achievement_emojis=emojis[:MAX_EMOJIS],
        milestones=[
            WrapMilestone(km=m["km"], label=m.get("label", ""))
            for m in sorted(
                json.loads(season.milestones_json or "[]"), key=lambda m: m["km"]
            )
            if m["km"] <= total_mm
        ],
        challenges=_challenges(session, user.id, period),
    )


def _utc_date(ul: AchievementUnlock) -> date_type:
    """SQLite hands the timestamp back naive; it was stored as UTC."""
    stamp = ul.unlocked_at
    if stamp.tzinfo is not None:
        stamp = stamp.astimezone(timezone.utc)
    return stamp.date()


def release_addon(session: Session) -> AddOn:
    """The add-on that decides whether everyone may open their recap."""
    addon = session.exec(select(AddOn).where(AddOn.key == ADDON_KEY)).first()
    if addon is None:
        addon = AddOn(
            key=ADDON_KEY,
            label="Saison-Rückblick",
            description="Persönlicher Rückblick auf die Saison für alle sichtbar.",
        )
    return addon


def release_events(session: Session) -> list[FeedEvent]:
    return list(
        session.exec(select(FeedEvent).where(FeedEvent.type == RELEASE_EVENT)).all()
    )
