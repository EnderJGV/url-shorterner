"""Exportação dos acessos em CSV."""
import csv
import io
from collections.abc import Iterator

from sqlalchemy import select

from app.database import SessionLocal
from app.models import ClickLog, Link
from app.stats import Period, browser, device, system

HEADER = [
    "data", "link", "destino", "aparelho", "navegador", "sistema", "pais", "estado", "cidade", "origem",
    "utm_source", "utm_medium", "utm_campaign", "destino_servido",
]
DEVICES = {
    "mobile": "Celular", "tablet": "Tablet", "desktop": "Computador", "bot": "Robô ou prévia", "unknown": "",
}


def _safe(value: str | None) -> str:
    # Os UTM vêm de quem acessa: sem o apóstrofo, a planilha executaria um texto como =HYPERLINK(...)
    return f"'{value}" if value and value[0] in "=+-@" else value or ""


def clicks_csv(workspace_id: int, period: Period, link_id: int | None) -> Iterator[str]:
    """Em partes, para não carregar todos os acessos na memória."""
    query = (
        select(ClickLog, Link.code, Link.original_url, device, browser, system)
        .join(Link, ClickLog.link_id == Link.id)
        .where(Link.workspace_id == workspace_id, Link.deleted_at.is_(None), period.contains(ClickLog.accessed_at))
        .order_by(ClickLog.accessed_at.desc(), ClickLog.id.desc())
    )
    if link_id is not None:
        query = query.where(Link.id == link_id)

    buffer = io.StringIO()
    # Ponto e vírgula e BOM: é o que o Excel em português abre direto, com os acentos certos
    buffer.write("\ufeff")
    writer = csv.writer(buffer, delimiter=";")
    writer.writerow(HEADER)
    with SessionLocal() as db:
        for rows in db.execute(query.execution_options(yield_per=1000)).partitions():
            for click, code, original_url, device_name, browser_name, system_name in rows:
                details = [
                    browser_name, system_name, click.country, click.region, click.city, click.source,
                    click.utm_source, click.utm_medium, click.utm_campaign, click.target_url,
                ]
                writer.writerow([
                    click.accessed_at.astimezone(period.tz).strftime("%Y-%m-%d %H:%M:%S"),
                    _safe(code), original_url, DEVICES[device_name], *map(_safe, details),
                ])
            yield buffer.getvalue()
            buffer.seek(0)
            buffer.truncate()
    yield buffer.getvalue()
