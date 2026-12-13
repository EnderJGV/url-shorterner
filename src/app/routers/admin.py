"""Rotas do painel, sempre limitadas aos links de quem está conectado."""
from datetime import date
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BeforeValidator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas, stats, utils
from app.audit import audit
from app.webhooks import emit, link_payload
from app.auth import ApiUser, EditableWorkspaceId, WorkspaceId
from app.database import get_db
from app.export import clicks_csv
from app.safety import check_destination
from app.services import get_all_details, get_link_or_404

router = APIRouter(prefix="/api", tags=["Painel"])


def parse_timezone(
    tz: Annotated[str, Query(description="Fuso que define em que dia cada acesso é contado")] = "UTC",
) -> ZoneInfo:
    try:
        return ZoneInfo(tz)
    except (KeyError, ValueError, OSError):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Fuso horário inválido"
        )


# O Literal sozinho não aceita o texto que vem na URL
Days = Annotated[
    Literal[7, 30, 90], BeforeValidator(int), Query(description="Período em dias, contando hoje")
]
MAX_PERIOD_DAYS = 366


def invalid(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=detail)


def get_period(
    tz: ZoneInfo = Depends(parse_timezone),
    days: Days = 30,
    start: Annotated[date | None, Query(description="Primeiro dia de um período personalizado")] = None,
    end: Annotated[date | None, Query(description="Último dia, inclusive. Com start, substitui days")] = None,
) -> stats.Period:
    if start is None and end is None:
        return stats.Period.last_days(days, tz)
    if start is None or end is None:
        raise invalid("Informe a data inicial e a final.")
    if start > end:
        raise invalid("A data inicial precisa vir antes da final.")
    if (end - start).days + 1 > MAX_PERIOD_DAYS:
        raise invalid(f"Escolha um período de até {MAX_PERIOD_DAYS} dias.")
    return stats.Period(start, end, tz)


PeriodParam = Annotated[stats.Period, Depends(get_period)]


@router.get("/links/{code}/stats", response_model=schemas.Stats)
def get_link_stats(
    code: str, workspace_id: WorkspaceId, period: PeriodParam, db: Session = Depends(get_db)
):
    """Acessos de um link por dia, aparelho, região, origem e campanha."""
    return stats.get_stats(db, period, workspace_id, get_link_or_404(code, db, workspace_id).id)


@router.get("/stats", response_model=schemas.Overview)
def get_overview(workspace_id: WorkspaceId, period: PeriodParam, db: Session = Depends(get_db)):
    """Acessos de todos os seus links somados, para o dashboard."""
    links = get_all_details(db, workspace_id)
    return schemas.Overview(
        **stats.get_stats(db, period, workspace_id),
        links_total=len(links),
        links_active=sum(link.status == "active" for link in links),
        top_links=stats.get_top_links(db, period, workspace_id),
    )


@router.get("/clicks.csv", response_class=StreamingResponse)
def export_clicks(
    workspace_id: WorkspaceId,
    period: PeriodParam,
    code: Annotated[str | None, Query(description="Só os acessos deste link")] = None,
    db: Session = Depends(get_db),
):
    """Baixa os acessos do período, um por linha."""
    link_id = get_link_or_404(code, db, workspace_id).id if code else None
    filename = f"acessos-{code or 'todos'}-{period.first_day}-a-{period.last_day}.csv"
    return StreamingResponse(
        clicks_csv(workspace_id, period, link_id),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"},
    )


@router.get("/audit", response_model=schemas.AuditPage)
def list_audit(
    workspace_id: WorkspaceId,
    db: Session = Depends(get_db),
    code: Annotated[str | None, Query(description="Só a atividade deste link")] = None,
    before: Annotated[int | None, Query(description="Continua a lista: o next_before da página anterior")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
):
    """Atividade do espaço, da mais recente para a mais antiga."""
    query = (
        select(models.AuditEvent, models.User.name)
        .outerjoin(models.User, models.User.id == models.AuditEvent.user_id)
        .where(models.AuditEvent.workspace_id == workspace_id)
        .order_by(models.AuditEvent.id.desc())
        .limit(limit + 1)
    )
    if code is not None:
        query = query.where(models.AuditEvent.link_code == code)
    if before is not None:
        query = query.where(models.AuditEvent.id < before)
    rows = db.execute(query).all()
    items = [
        schemas.AuditItem(
            id=event.id, action=event.action, user_name=name, link_code=event.link_code,
            data=event.data, created_at=event.created_at,
        )
        for event, name in rows[:limit]
    ]
    return schemas.AuditPage(items=items, next_before=items[-1].id if len(rows) > limit else None)


@router.get("/stats/compare", response_model=list[schemas.CompareSeries])
def compare_links(
    workspace_id: WorkspaceId,
    period: PeriodParam,
    db: Session = Depends(get_db),
    codes: Annotated[str, Query(description="De 2 a 5 códigos separados por vírgula")] = "",
):
    """Acessos por dia de vários links no mesmo período, para comparar."""
    wanted = list(dict.fromkeys(code.strip() for code in codes.split(",") if code.strip()))
    if not 2 <= len(wanted) <= 5:
        raise invalid("Escolha de 2 a 5 links para comparar.")
    series = []
    for code in wanted:
        data = stats.get_stats(db, period, workspace_id, get_link_or_404(code, db, workspace_id).id)
        series.append(schemas.CompareSeries(code=code, total=data["period_total"], by_day=data["by_day"]))
    return series
