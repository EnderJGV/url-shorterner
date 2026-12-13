from contextlib import asynccontextmanager
from datetime import timedelta

from alembic import command
from alembic.config import Config
from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import BASE_DIR, settings
from app.database import get_db
from app.geo import get_reader
from app.ratelimit import client_ip, hit
from app.routers import admin, auth, workspaces
from app.services import claim_click, get_link_or_404, link_status, register_click
from app.traffic import add_campaign, describe_visit

# Sem isto, o navegador poderia guardar a resposta e ignorar uma edição ou reativação do link
NO_STORE = {"Cache-Control": "no-store"}
# Por IP: bem acima do uso normal, mas segura robôs que disparam acessos em massa
REDIRECT_LIMIT_PER_MINUTE = 120


@asynccontextmanager
async def lifespan(app: FastAPI):
    command.upgrade(Config(BASE_DIR / "alembic.ini"), "head")
    get_reader()  # avisa já no início se faltar a base de regiões
    yield


app = FastAPI(title="URL Shortener API", lifespan=lifespan)

if settings.cors_origin_list:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "X-Workspace-Id", "Authorization"],
        allow_credentials=True,
    )

app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(workspaces.router)
app.include_router(workspaces.invites_router)


@app.get("/api/health", tags=["Saúde"])
def health(response: Response, db: Session = Depends(get_db)):
    """Usada pelo Docker e por monitores. Responde 503 se o banco não responder."""
    try:
        db.execute(text("SELECT 1"))
        database = True
    except SQLAlchemyError:
        database = False
    if not database:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return {"status": "ok" if database else "error", "database": database, "geoip": get_reader() is not None}


@app.get("/{code}", tags=["Links curtos"])
def redirect_to_url(
    code: str,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    hit(f"redirect:{client_ip(request)}", REDIRECT_LIMIT_PER_MINUTE, timedelta(minutes=1))
    link = get_link_or_404(code, db)
    limited = link.max_clicks is not None
    state = link_status(link, link.click_count)
    if state == "active" and limited and not claim_click(link, db):
        state = "expired"  # outro acesso levou o último clique
    if state != "active":
        detail = "Este link está pausado." if state == "paused" else "Este link expirou."
        raise HTTPException(status_code=status.HTTP_410_GONE, detail=detail, headers=NO_STORE)

    visit = describe_visit(request.headers, request.query_params, link.original_url, request.url.hostname)
    ip = request.client.host if request.client else None
    background_tasks.add_task(register_click, link.id, ip, visit, counted=limited)
    return RedirectResponse(
        url=add_campaign(link.original_url, request.query_params), status_code=status.HTTP_307_TEMPORARY_REDIRECT, headers=NO_STORE
    )
