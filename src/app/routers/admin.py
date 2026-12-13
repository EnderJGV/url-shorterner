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
from app.services import get_all_details, get_link_or_404, to_details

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


@router.post("/links", response_model=schemas.LinkResponse, status_code=status.HTTP_201_CREATED)
def create_link(
    payload: schemas.LinkCreate,
    request: Request,
    workspace_id: EditableWorkspaceId,
    user: ApiUser,
    db: Session = Depends(get_db),
):
    check_destination(str(payload.original_url), request)
    link = models.Link(
        workspace_id=workspace_id,
        code=payload.custom_alias or utils.generate_short_code(),
        original_url=str(payload.original_url),
        expires_at=payload.expires_at,
        max_clicks=payload.max_clicks,
    )
    db.add(link)
    audit(db, workspace_id, user, "link.created", link.code, original_url=link.original_url)
    emit(db, workspace_id, "link.created", link_payload(link))
    try:
        db.commit()
    except IntegrityError:
        # O índice único de links.code evita duplicatas mesmo com requisições simultâneas
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Código já está em uso")

    db.refresh(link)
    return link


@router.get("/links", response_model=list[schemas.LinkDetails])
def list_links(workspace_id: WorkspaceId, db: Session = Depends(get_db)):
    """Lista todos os seus links, do mais novo para o mais antigo."""
    return get_all_details(db, workspace_id)


@router.get("/links/{code}", response_model=schemas.LinkDetails)
def get_link(code: str, workspace_id: WorkspaceId, db: Session = Depends(get_db)):
    """Mostra o estado do link sem contar como acesso."""
    link = get_link_or_404(code, db, workspace_id)
    return to_details(link)


@router.patch("/links/{code}", response_model=schemas.LinkDetails)
def update_link(
    code: str,
    payload: schemas.LinkUpdate,
    request: Request,
    workspace_id: EditableWorkspaceId,
    user: ApiUser,
    db: Session = Depends(get_db),
):
    """Altera só os campos enviados. Com `is_active: false`, o link fica pausado."""
    link = get_link_or_404(code, db, workspace_id)
    changes = payload.model_dump(exclude_unset=True)
    if "original_url" in changes:
        changes["original_url"] = str(changes["original_url"])
        check_destination(changes["original_url"], request)
    changed = {field: value for field, value in changes.items() if getattr(link, field) != value}
    for field, value in changed.items():
        setattr(link, field, value)
    if set(changed) == {"is_active"}:
        audit(db, workspace_id, user, "link.resumed" if link.is_active else "link.paused", link.code)
    elif changed:
        audit(db, workspace_id, user, "link.updated", link.code, **changed)
    if changed:
        emit(db, workspace_id, "link.updated", {**link_payload(link), "changed": sorted(changed)})
    db.commit()
    return to_details(link)


@router.delete("/links/{code}", status_code=status.HTTP_204_NO_CONTENT)
def delete_link(code: str, workspace_id: EditableWorkspaceId, user: ApiUser, db: Session = Depends(get_db)):
    """Exclui o link e todos os acessos dele. Não dá para desfazer."""
    link = get_link_or_404(code, db, workspace_id)
    audit(db, workspace_id, user, "link.deleted", link.code, original_url=link.original_url)
    emit(db, workspace_id, "link.deleted", link_payload(link))
    db.delete(link)
    db.commit()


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
