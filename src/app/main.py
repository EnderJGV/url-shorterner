from contextlib import asynccontextmanager
from datetime import timedelta

from alembic import command
from alembic.config import Config
from typing import Annotated

from fastapi import BackgroundTasks, Depends, FastAPI, Form, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import models, pages
from app.auth import verify_password
from app.config import BASE_DIR, settings
from app.database import get_db
from app.geo import get_reader
from app.observability import install as install_observability, setup_logging
from app.ratelimit import client_ip, hit
from app.routers import admin, auth, links, workspaces
from app.services import claim_click, get_link_or_404, link_status, register_click
from app.geo import locate
from app.routing import choose_target
from app.traffic import add_campaign, describe_visit, is_preview_bot

# Sem isto, o navegador poderia guardar a resposta e ignorar uma edição ou reativação do link
NO_STORE = {"Cache-Control": "no-store"}
# Por IP: bem acima do uso normal, mas segura robôs que disparam acessos em massa
REDIRECT_LIMIT_PER_MINUTE = 120


@asynccontextmanager
async def lifespan(app: FastAPI):
    command.upgrade(Config(BASE_DIR / "alembic.ini"), "head")
    get_reader()  # avisa já no início se faltar a base de regiões
    yield


setup_logging()
app = FastAPI(title="URL Shortener API", lifespan=lifespan)
install_observability(app)

if settings.cors_origin_list:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "X-Workspace-Id", "Authorization"],
        allow_credentials=True,
    )

app.include_router(auth.router)
app.include_router(links.router)
app.include_router(admin.router)
app.include_router(workspaces.router)
app.include_router(workspaces.invites_router)
app.include_router(workspaces.domains_router)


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


UNAVAILABLE = {
    "paused": "Este link está pausado.",
    "expired": "Este link expirou.",
    "scheduled": "Este link ainda não está disponível.",
}
PASSWORD_LIMIT = 10  # tentativas por IP e link a cada 15 minutos


def _find_link(code: str, request: Request, db: Session) -> models.Link:
    """Num domínio próprio, só os links dele. No domínio principal, qualquer link."""
    link = get_link_or_404(code, db)
    host = (request.url.hostname or "").lower()
    domain = db.scalar(select(models.Domain).where(models.Domain.hostname == host, models.Domain.verified_at.is_not(None)))
    if domain is not None and link.domain_id != domain.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Link não encontrado")
    return link


def _follow(link: models.Link, request: Request, db: Session, background_tasks: BackgroundTasks, redirect_status: int):
    limited = link.max_clicks is not None
    state = link_status(link, link.click_count)
    if state == "active" and limited and not claim_click(link, db):
        state = "expired"  # outro acesso levou o último clique
    if state != "active":
        if link.fallback_url:
            return RedirectResponse(link.fallback_url, status_code=status.HTTP_307_TEMPORARY_REDIRECT, headers=NO_STORE)
        if pages.wants_html(request.headers.get("accept")):
            return pages.unavailable_page(UNAVAILABLE[state], status.HTTP_410_GONE)
        raise HTTPException(status_code=status.HTTP_410_GONE, detail=UNAVAILABLE[state], headers=NO_STORE)

    ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent", "")
    target = choose_target(link, user_agent, request.headers.get("accept-language"), lambda: locate(ip).country)
    visit = describe_visit(request.headers, request.query_params, target, request.url.hostname)
    background_tasks.add_task(register_click, link.id, ip, {**visit, "target_url": target}, counted=limited)
    return RedirectResponse(url=add_campaign(target, request.query_params), status_code=redirect_status, headers=NO_STORE)


@app.get("/{code}", tags=["Links curtos"])
def redirect_to_url(
    code: str,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    hit(f"redirect:{client_ip(request)}", REDIRECT_LIMIT_PER_MINUTE, timedelta(minutes=1))
    link = _find_link(code, request, db)
    # Prévia escolhida para WhatsApp, Slack e redes sociais: o robô lê as meta tags e não conta como acesso
    if link.og_title and is_preview_bot(request.headers.get("user-agent", "")):
        return pages.preview_page(link.og_title, link.og_description, link.og_image, str(request.url))
    if link.password_hash and link_status(link, link.click_count) == "active":
        return pages.password_page(code)
    return _follow(link, request, db, background_tasks, link.redirect_type)


@app.post("/{code}", tags=["Links curtos"], include_in_schema=False)
def unlock_link(
    code: str,
    request: Request,
    background_tasks: BackgroundTasks,
    password: Annotated[str, Form(max_length=128)],
    db: Session = Depends(get_db),
):
    """Formulário da página de senha. Senha certa: redireciona com 303, que vira GET no destino."""
    link = _find_link(code, request, db)
    if not link.password_hash:
        return RedirectResponse(f"/{code}", status_code=status.HTTP_303_SEE_OTHER)
    try:
        hit(f"link-password:{client_ip(request)}:{link.id}", PASSWORD_LIMIT, timedelta(minutes=15))
    except HTTPException:
        return pages.password_page(code, "Muitas tentativas. Espere alguns minutos.", status.HTTP_429_TOO_MANY_REQUESTS)
    if not verify_password(link.password_hash, password):
        return pages.password_page(code, "Senha incorreta.", status.HTTP_401_UNAUTHORIZED)
    return _follow(link, request, db, background_tasks, status.HTTP_303_SEE_OTHER)
