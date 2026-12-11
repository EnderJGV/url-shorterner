from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas, utils
from app.database import Base, SessionLocal, engine, get_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="URL Shortener API", lifespan=lifespan)


def register_click(link_id: int, user_agent: str | None):
    db = SessionLocal()
    try:
        # A coluna é NOT NULL e tem 512 caracteres: sem isso o clique não seria contado
        log = models.ClickLog(link_id=link_id, user_agent=(user_agent or "")[:512])
        db.add(log)
        db.commit()
    finally:
        db.close()


def is_expired(link: models.Link, db: Session) -> bool:
    if not link.is_active:
        return True
    if link.expires_at is not None and link.expires_at <= datetime.now(timezone.utc):
        return True
    if link.max_clicks is not None:
        clicks = db.scalar(
            select(func.count()).select_from(models.ClickLog).where(models.ClickLog.link_id == link.id)
        )
        return clicks >= link.max_clicks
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


@app.get("/{code}")
def redirect_to_url(
    code: str,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    link = db.scalar(select(models.Link).where(models.Link.code == code))
    if not link:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Link não encontrado")

    if is_expired(link, db):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="Este link expirou.")

    background_tasks.add_task(register_click, link.id, request.headers.get("user-agent"))
    return RedirectResponse(url=link.original_url, status_code=status.HTTP_307_TEMPORARY_REDIRECT)
