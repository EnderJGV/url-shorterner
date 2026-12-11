"""Consultas dos gráficos: acessos por dia, por aparelho e links mais acessados."""
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.models import ClickLog, Link

TOP_LINKS = 5

# A ordem importa: robôs costumam se apresentar também como celular ou computador
_user_agent = ClickLog.user_agent
_device = case(
    (
        _user_agent.regexp_match(
            "bot|crawl|spider|slurp|preview|headless|facebookexternalhit|whatsapp|curl|wget|python", "i"
        ),
        "bot",
    ),
    (_user_agent.regexp_match("ipad|tablet|android(?!.*mobile)", "i"), "tablet"),
    (_user_agent.regexp_match("mobi|iphone|android", "i"), "mobile"),
    (_user_agent.regexp_match("windows|macintosh|linux|x11|cros", "i"), "desktop"),
    else_="unknown",
)


def period_start(days: int, tz: ZoneInfo) -> datetime:
    """Meia-noite do primeiro dia do período. Hoje conta como um dia."""
    first_day = datetime.now(tz).date() - timedelta(days=days - 1)
    return datetime.combine(first_day, time.min, tzinfo=tz)


def get_stats(
    db: Session, days: int, tz: ZoneInfo, workspace_id: int, link_id: int | None = None
) -> dict:
    """Dados de um link ou, sem link_id, de todos os links do espaço."""
    scope = [ClickLog.link_id.in_(select(Link.id).where(Link.workspace_id == workspace_id))]
    if link_id is not None:
        scope.append(ClickLog.link_id == link_id)
    start = period_start(days, tz)

    total, last_access = db.execute(
        select(func.count(), func.max(ClickLog.accessed_at)).where(*scope)
    ).one()

    clicks = (
        select(
            func.date(func.timezone(tz.key, ClickLog.accessed_at)).label("day"),
            _device.label("device"),
        )
        .where(ClickLog.accessed_at >= start, *scope)
        .subquery()
    )
    per_day = dict(db.execute(select(clicks.c.day, func.count()).group_by(clicks.c.day)).all())
    devices = db.execute(
        select(clicks.c.device, func.count().label("clicks"))
        .group_by(clicks.c.device)
        .order_by(func.count().desc(), clicks.c.device)
    )

    period = [start.date() + timedelta(days=n) for n in range(days)]
    by_day = [{"date": day, "clicks": per_day.get(day, 0)} for day in period]
    return {
        "total": total,
        "period_total": sum(day["clicks"] for day in by_day),
        "last_access": last_access,
        "by_day": by_day,
        "devices": [{"device": row.device, "clicks": row.clicks} for row in devices],
    }


def get_top_links(db: Session, days: int, tz: ZoneInfo, workspace_id: int) -> list[dict]:
    clicks = func.count().label("clicks")
    rows = db.execute(
        select(Link.code, Link.original_url, clicks)
        .join(ClickLog, ClickLog.link_id == Link.id)
        .where(Link.workspace_id == workspace_id, ClickLog.accessed_at >= period_start(days, tz))
        .group_by(Link.id)
        .order_by(clicks.desc(), Link.code)
        .limit(TOP_LINKS)
    )
    return [dict(row) for row in rows.mappings()]
