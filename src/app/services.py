"""Regras dos links usadas pelo redirecionamento e pelo painel."""
import hashlib
import secrets
from datetime import datetime, timezone
from typing import Literal

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import SessionLocal
from app.geo import locate
from app.webhooks import emit

# O que um webhook de click.created recebe. Nunca o IP
CLICK_FIELDS = ("user_agent", "country", "region", "city", "source", "utm_source", "utm_medium", "utm_campaign")


def get_link_or_404(
    code: str, db: Session, workspace_id: int | None = None, *, deleted: bool = False
) -> models.Link:
    """No painel, informe workspace_id: links de outras contas se comportam como inexistentes.

    Links na lixeira só aparecem com deleted=True (restaurar ou excluir de vez).
    """
    query = select(models.Link).where(
        models.Link.code == code,
        models.Link.deleted_at.is_not(None) if deleted else models.Link.deleted_at.is_(None),
    )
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


def link_status(link: models.Link, clicks: int) -> Literal["active", "paused", "expired", "scheduled"]:
    now = datetime.now(timezone.utc)
    if not link.is_active:
        return "paused"
    if link.expires_at is not None and link.expires_at <= now:
        return "expired"
    if link.starts_at is not None and link.starts_at > now:
        return "scheduled"
    if link.max_clicks is not None and clicks >= link.max_clicks:
        return "expired"
    return "active"


def to_details(link: models.Link) -> schemas.LinkDetails:
    return schemas.LinkDetails(
        **schemas.LinkResponse.from_link(link).model_dump(),
        created_at=link.created_at,
        clicks=link.click_count,
        status=link_status(link, link.click_count),
    )


def get_all_details(
    db: Session, workspace_id: int, *, trash: bool = False, tag: str | None = None
) -> list[schemas.LinkDetails]:
    """Links do espaço, do mais novo para o mais antigo. trash: só os da lixeira."""
    query = (
        select(models.Link)
        .where(
            models.Link.workspace_id == workspace_id,
            models.Link.deleted_at.is_not(None) if trash else models.Link.deleted_at.is_(None),
        )
        .order_by(models.Link.created_at.desc(), models.Link.id.desc())
    )
    if tag is not None:
        query = query.where(models.Link.tags.any(models.Tag.name == tag))
    return [to_details(link) for link in db.scalars(query)]


def _daily_salt(db: Session) -> str:
    today = datetime.now(timezone.utc).date()
    db.execute(
        insert(models.DailySalt).values(day=today, salt=secrets.token_hex(32)).on_conflict_do_nothing(index_elements=["day"])
    )
    return db.scalar(select(models.DailySalt.salt).where(models.DailySalt.day == today))


def visitor_hash(db: Session, ip: str | None, user_agent: str, link_id: int) -> str | None:
    if not ip:
        return None
    raw = f"{_daily_salt(db)}|{ip}|{user_agent}|{link_id}"
    return hashlib.sha256(raw.encode()).hexdigest()


def register_click(link_id: int, ip: str | None, visit: dict[str, str | None], counted: bool = False):
    """Grava o acesso. counted: o total já foi somado por claim_click."""
    with SessionLocal() as db:
        visitor = visitor_hash(db, ip, visit.get("user_agent") or "", link_id)
        click = models.ClickLog(link_id=link_id, visitor_hash=visitor, **visit, **locate(ip)._asdict())
        db.add(click)
        link = db.get(models.Link, link_id)
        if link is not None:
            emit(db, link.workspace_id, "click.created", {
                "code": link.code,
                "accessed_at": datetime.now(timezone.utc).isoformat(),
                **{field: getattr(click, field) for field in CLICK_FIELDS},
            })
        if not counted:
            db.execute(
                update(models.Link).where(models.Link.id == link_id).values(click_count=models.Link.click_count + 1)
            )
        try:
            db.commit()
        except IntegrityError:
            db.rollback()  # o link foi excluído entre o acesso e o registro
