from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from pydantic import BeforeValidator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas, stats, utils
from app.config import settings
from app.database import Base, SessionLocal, engine, get_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="URL Shortener API", lifespan=lifespan)

if settings.cors_origin_list:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )


def register_click(link_id: int, user_agent: str | None):
    db = SessionLocal()
    try:
        # A coluna é NOT NULL e tem 512 caracteres: sem isso o clique não seria contado
        log = models.ClickLog(link_id=link_id, user_agent=(user_agent or "")[:512])
        db.add(log)
        db.commit()
    finally:
        db.close()


def get_link_or_404(code: str, db: Session) -> models.Link:
    link = db.scalar(select(models.Link).where(models.Link.code == code))
    if not link:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Link não encontrado")
    return link


def count_clicks(link: models.Link, db: Session) -> int:
    return db.scalar(
        select(func.count()).select_from(models.ClickLog).where(models.ClickLog.link_id == link.id)
    )


def is_expired(link: models.Link, clicks: int) -> bool:
    if not link.is_active:
        return True
    if link.expires_at is not None and link.expires_at <= datetime.now(timezone.utc):
        return True
    return link.max_clicks is not None and clicks >= link.max_clicks


def to_details(link: models.Link, clicks: int) -> schemas.LinkDetails:
    return schemas.LinkDetails(
        **schemas.LinkResponse.model_validate(link).model_dump(),
        created_at=link.created_at,
        clicks=clicks,
        status="expired" if is_expired(link, clicks) else "active",
    )


def get_all_details(db: Session) -> list[schemas.LinkDetails]:
    """Todos os links, do mais novo para o mais antigo, com uma única consulta."""
    rows = db.execute(
        select(models.Link, func.count(models.ClickLog.id))
        .outerjoin(models.ClickLog)
        .group_by(models.Link.id)
        .order_by(models.Link.created_at.desc(), models.Link.id.desc())
    )
    return [to_details(link, clicks) for link, clicks in rows]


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
Days = Annotated[Literal[7, 30, 90], BeforeValidator(int), Query(description="Período em dias, contando hoje")]


@app.post("/links", response_model=schemas.LinkResponse, status_code=status.HTTP_201_CREATED)
def create_link(payload: schemas.LinkCreate, db: Session = Depends(get_db)):
    link = models.Link(
        code=payload.custom_alias or utils.generate_short_code(),
        original_url=str(payload.original_url),
        expires_at=payload.expires_at,
        max_clicks=payload.max_clicks,
    )
    db.add(link)
    try:
        db.commit()
    except IntegrityError:
        # O índice único de links.code evita duplicatas mesmo com requisições simultâneas
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Código já está em uso")

    db.refresh(link)
    return link


@app.get("/links", response_model=list[schemas.LinkDetails])
def list_links(db: Session = Depends(get_db)):
    """Lista todos os links cadastrados, do mais novo para o mais antigo."""
    return get_all_details(db)


@app.get("/links/{code}", response_model=schemas.LinkDetails)
def get_link(code: str, db: Session = Depends(get_db)):
    """Mostra o estado do link sem contar como acesso."""
    link = get_link_or_404(code, db)
    return to_details(link, count_clicks(link, db))


@app.get("/links/{code}/stats", response_model=schemas.Stats)
def get_link_stats(
    code: str, days: Days = 30, tz: ZoneInfo = Depends(parse_timezone), db: Session = Depends(get_db)
):
    """Acessos de um link por dia e por aparelho."""
    return stats.get_stats(db, days, tz, get_link_or_404(code, db).id)


@app.get("/api/stats", response_model=schemas.Overview)
def get_overview(days: Days = 30, tz: ZoneInfo = Depends(parse_timezone), db: Session = Depends(get_db)):
    """Acessos de todos os links somados, para o dashboard."""
    links = get_all_details(db)
    return schemas.Overview(
        **stats.get_stats(db, days, tz),
        links_total=len(links),
        links_active=sum(link.status == "active" for link in links),
        top_links=stats.get_top_links(db, days, tz),
    )


@app.get("/{code}")
def redirect_to_url(
    code: str,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    link = get_link_or_404(code, db)
    clicks = count_clicks(link, db) if link.max_clicks is not None else 0
    if is_expired(link, clicks):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="Este link expirou.")

    background_tasks.add_task(register_click, link.id, request.headers.get("user-agent"))
    return RedirectResponse(url=link.original_url, status_code=status.HTTP_307_TEMPORARY_REDIRECT)
