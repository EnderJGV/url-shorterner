"""Regras dos links usadas pelo redirecionamento e pelo painel."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import SessionLocal
from app.geo import locate


def get_link_or_404(code: str, db: Session, workspace_id: int | None = None) -> models.Link:
    """No painel, informe workspace_id: links de outras contas se comportam como inexistentes."""
    query = select(models.Link).where(models.Link.code == code)
    if workspace_id is not None:
        query = query.where(models.Link.workspace_id == workspace_id)
    link = db.scalar(query)
    if not link:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Link não encontrado")
    return link


def claim_click(link: models.Link, db: Session) -> bool:
    """Reserva um dos cliques de um link com max_clicks. Falso se já acabaram.

    Uma única instrução: com muitos acessos ao mesmo tempo, o limite nunca passa.
    """
    claimed = db.scalar(
        update(models.Link)
        .where(models.Link.id == link.id, models.Link.click_count < models.Link.max_clicks)
        .values(click_count=models.Link.click_count + 1)
        .returning(models.Link.id)
    )
    db.commit()
    return claimed is not None


def link_status(link: models.Link, clicks: int) -> Literal["active", "paused", "expired"]:
    if not link.is_active:
        return "paused"
    if link.expires_at is not None and link.expires_at <= datetime.now(timezone.utc):
        return "expired"
    if link.max_clicks is not None and clicks >= link.max_clicks:
        return "expired"
    return "active"


def to_details(link: models.Link) -> schemas.LinkDetails:
    return schemas.LinkDetails(
        **schemas.LinkResponse.model_validate(link).model_dump(),
        created_at=link.created_at,
        clicks=link.click_count,
        status=link_status(link, link.click_count),
    )


def get_all_details(db: Session, workspace_id: int) -> list[schemas.LinkDetails]:
    """Links do espaço, do mais novo para o mais antigo."""
    links = db.scalars(
        select(models.Link)
        .where(models.Link.workspace_id == workspace_id)
        .order_by(models.Link.created_at.desc(), models.Link.id.desc())
    )
    return [to_details(link) for link in links]


def register_click(link_id: int, ip: str | None, visit: dict[str, str | None], counted: bool = False):
    """Grava o acesso. counted: o total já foi somado por claim_click."""
    with SessionLocal() as db:
        db.add(models.ClickLog(link_id=link_id, **visit, **locate(ip)._asdict()))
        if not counted:
            db.execute(
                update(models.Link).where(models.Link.id == link_id).values(click_count=models.Link.click_count + 1)
            )
        try:
            db.commit()
        except IntegrityError:
            db.rollback()  # o link foi excluído entre o acesso e o registro
