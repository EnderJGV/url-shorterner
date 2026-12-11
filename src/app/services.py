"""Regras dos links usadas pelo redirecionamento e pelo painel."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import SessionLocal


def get_link_or_404(code: str, db: Session, workspace_id: int | None = None) -> models.Link:
    """No painel, informe workspace_id: links de outras contas se comportam como inexistentes."""
    query = select(models.Link).where(models.Link.code == code)
    if workspace_id is not None:
        query = query.where(models.Link.workspace_id == workspace_id)
    link = db.scalar(query)
    if not link:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Link não encontrado")
    return link


def count_clicks(link: models.Link, db: Session) -> int:
    return db.scalar(
        select(func.count()).select_from(models.ClickLog).where(models.ClickLog.link_id == link.id)
    )


def link_status(link: models.Link, clicks: int) -> Literal["active", "paused", "expired"]:
    if not link.is_active:
        return "paused"
    if link.expires_at is not None and link.expires_at <= datetime.now(timezone.utc):
        return "expired"
    if link.max_clicks is not None and clicks >= link.max_clicks:
        return "expired"
    return "active"


def to_details(link: models.Link, clicks: int) -> schemas.LinkDetails:
    return schemas.LinkDetails(
        **schemas.LinkResponse.model_validate(link).model_dump(),
        created_at=link.created_at,
        clicks=clicks,
        status=link_status(link, clicks),
    )


def get_all_details(db: Session, workspace_id: int) -> list[schemas.LinkDetails]:
    """Links do espaço, do mais novo para o mais antigo, com uma única consulta."""
    rows = db.execute(
        select(models.Link, func.count(models.ClickLog.id))
        .outerjoin(models.ClickLog)
        .where(models.Link.workspace_id == workspace_id)
        .group_by(models.Link.id)
        .order_by(models.Link.created_at.desc(), models.Link.id.desc())
    )
    return [to_details(link, clicks) for link, clicks in rows]


def register_click(link_id: int, user_agent: str | None):
    with SessionLocal() as db:
        # A coluna é NOT NULL e tem 512 caracteres: sem isso o clique não seria contado
        db.add(models.ClickLog(link_id=link_id, user_agent=(user_agent or "")[:512]))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()  # o link foi excluído entre o acesso e o registro
