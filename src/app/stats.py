"""Consultas dos gráficos: acessos por dia, aparelho, região, origem e campanha, e links mais acessados."""
from datetime import date, datetime, time, timedelta
from typing import NamedTuple
from zoneinfo import ZoneInfo

from sqlalchemy import Integer, case, extract, func, select
from sqlalchemy.orm import Session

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


class Period(NamedTuple):
    """Dias do primeiro ao último, inclusive, no fuso de quem consulta."""

    first_day: date
    last_day: date
    tz: ZoneInfo

    @classmethod
    def last_days(cls, days: int, tz: ZoneInfo) -> "Period":
        """Os últimos dias, contando hoje."""
        today = datetime.now(tz).date()
        return cls(today - timedelta(days=days - 1), today, tz)

    @property
    def days(self) -> int:
        return (self.last_day - self.first_day).days + 1

    @property
    def start(self) -> datetime:
        return datetime.combine(self.first_day, time.min, tzinfo=self.tz)

    @property
    def end(self) -> datetime:
        """Meia-noite do dia seguinte ao último. Os acessos contam até antes dela."""
        return datetime.combine(self.last_day + timedelta(days=1), time.min, tzinfo=self.tz)

    def contains(self, column):
        return (column >= self.start) & (column < self.end)


def get_stats(db: Session, period: Period, workspace_id: int, link_id: int | None = None) -> dict:
    """Dados de um link ou, sem link_id, de todos os links do espaço."""
    scope = [ClickLog.link_id.in_(select(Link.id).where(Link.workspace_id == workspace_id, Link.deleted_at.is_(None)))]
    if link_id is not None:
        scope.append(ClickLog.link_id == link_id)
    tz, days = period.tz, period.days

    total, last_access = db.execute(
        select(func.count(), func.max(ClickLog.accessed_at)).where(*scope)
    ).one()

    # O mesmo número de dias logo antes. Se o período chega até agora, o anterior vai até a mesma
    # hora: hoje ainda não terminou, e comparar com um dia inteiro seria injusto
    previous_start = period.start - timedelta(days=days)
    previous_end = min(period.end, datetime.now(tz)) - timedelta(days=days)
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
            ClickLog.target_url.label("target"),
        )
        .where(period.contains(ClickLog.accessed_at), *scope)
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

    all_days = [period.first_day + timedelta(days=n) for n in range(days)]
    by_day = [{"date": day, "clicks": per_day.get(day, 0)} for day in all_days]
    return {
        "total": total,
        "period_total": sum(day["clicks"] for day in by_day),
        "previous_total": previous_total,
        "last_access": last_access,
        "by_day": by_day,
        "by_hour": top("weekday", "hour", limit=None),
        "devices": top("device"),
        "countries": top("country"),
        "regions": top("country", "region"),
        "cities": top("country", "region", "city"),
        "sources": top("source"),
        "campaigns": top("campaign"),
        "targets": top("target"),
    }


def get_top_links(db: Session, period: Period, workspace_id: int) -> list[dict]:
    clicks = func.count().label("clicks")
    rows = db.execute(
        select(Link.code, Link.original_url, clicks)
        .join(ClickLog, ClickLog.link_id == Link.id)
        .where(Link.workspace_id == workspace_id, Link.deleted_at.is_(None), period.contains(ClickLog.accessed_at))
        .group_by(Link.id)
        .order_by(clicks.desc(), Link.code)
        .limit(TOP_LINKS)
    )
    return [dict(row) for row in rows.mappings()]
