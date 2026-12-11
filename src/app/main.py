from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas, utils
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


def is_expired(link: models.Link, db: Session) -> bool:
    if not link.is_active:
        return True
    if link.expires_at is not None and link.expires_at <= datetime.now(timezone.utc):
        return True
    if link.max_clicks is not None:
        return count_clicks(link, db) >= link.max_clicks
    return False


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


@app.get("/links/{code}", response_model=schemas.LinkDetails)
def get_link(code: str, db: Session = Depends(get_db)):
    """Mostra o estado do link sem contar como acesso."""
    link = get_link_or_404(code, db)
    return schemas.LinkDetails(
        **schemas.LinkResponse.model_validate(link).model_dump(),
        created_at=link.created_at,
        clicks=count_clicks(link, db),
        status="expired" if is_expired(link, db) else "active",
    )


@app.get("/{code}")
def redirect_to_url(
    code: str,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    link = get_link_or_404(code, db)
    if is_expired(link, db):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="Este link expirou.")

    background_tasks.add_task(register_click, link.id, request.headers.get("user-agent"))
    return RedirectResponse(url=link.original_url, status_code=status.HTTP_307_TEMPORARY_REDIRECT)
