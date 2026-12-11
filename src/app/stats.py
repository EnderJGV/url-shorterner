"""Consultas dos gráficos: acessos por dia, aparelho, região, origem e campanha, e links mais acessados."""
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import Integer, case, extract, func, select
from sqlalchemy.orm import Session

from app.geo import get_provider
from app.models import ClickLog, Link

TOP_LINKS = 5
TOP_GROUPS = 10

# A ordem importa: robôs costumam se apresentar também como celular ou computador
_user_agent = ClickLog.user_agent
device = case(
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

    # Até a mesma hora: hoje ainda não terminou, e comparar com um dia inteiro seria injusto
    previous_start = datetime.combine(start.date() - timedelta(days=days), time.min, tzinfo=tz)
    previous_end = datetime.now(tz) - timedelta(days=days)
    previous_total = db.scalar(
        select(func.count()).where(
            ClickLog.accessed_at >= previous_start, ClickLog.accessed_at < previous_end, *scope
        )
    )

    local_time = func.timezone(tz.key, ClickLog.accessed_at)
    clicks = (
        select(
            func.date(local_time).label("day"),
            extract("isodow", local_time).cast(Integer).label("weekday"),
            extract("hour", local_time).cast(Integer).label("hour"),
            device.label("device"),
            ClickLog.country,
            ClickLog.region,
            ClickLog.city,
            ClickLog.source,
            ClickLog.utm_campaign.label("campaign"),
        )
        .where(ClickLog.accessed_at >= start, *scope)
        .subquery()
    )
    per_day = dict(db.execute(select(clicks.c.day, func.count()).group_by(clicks.c.day)).all())

    def top(*names: str, limit: int | None = TOP_GROUPS) -> list[dict]:
        """Grupos com mais acessos. Nulo é o grupo sem a informação."""
        columns = [clicks.c[name] for name in names]
        rows = db.execute(
            select(*columns, func.count().label("clicks"))
            .group_by(*columns)
            .order_by(func.count().desc(), *columns)
            .limit(limit)
        )
        return [dict(row) for row in rows.mappings()]

    period = [start.date() + timedelta(days=n) for n in range(days)]
    by_day = [{"date": day, "clicks": per_day.get(day, 0)} for day in period]
    return {
        "total": total,
        "period_total": sum(day["clicks"] for day in by_day),
        "previous_total": previous_total,
        "last_access": last_access,
        "by_day": by_day,
        "by_hour": top("weekday", "hour", limit=None),
        "devices": top("device"),
        "region_provider": get_provider(),
        "countries": top("country"),
        "regions": top("country", "region"),
        "cities": top("country", "region", "city"),
        "sources": top("source"),
        "campaigns": top("campaign"),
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
