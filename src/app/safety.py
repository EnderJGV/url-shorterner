"""Recusa destinos perigosos: o próprio encurtador (loop), domínios bloqueados e endereços marcados pelo Google."""
import logging
from pathlib import Path
from typing import TYPE_CHECKING
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException, Request, status

from app.config import settings

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

    from app import models

logger = logging.getLogger("uvicorn.error")

SAFE_BROWSING_URL = "https://safebrowsing.googleapis.com/v4/threatMatches:find"
THREATS = ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"]

_blocklist: tuple[float, frozenset[str]] = (-1.0, frozenset())


def _host(url: str) -> str:
    return (urlsplit(url).hostname or "").lower().rstrip(".")


def _origin(url: str) -> str:
    """Domínio e porta: em desenvolvimento, outro serviço em localhost pode ser destino."""
    parts = urlsplit(url)
    try:
        port = parts.port or {"http": 80, "https": 443}.get(parts.scheme)
    except ValueError:
        port = None
    return f"{_host(url)}:{port}"


def _matches(host: str, domains: frozenset[str] | set[str]) -> bool:
    """O domínio ou qualquer subdomínio dele."""
    parts = host.split(".")
    return any(".".join(parts[i:]) in domains for i in range(len(parts)))


def blocked_domains() -> frozenset[str]:
    """Um domínio por linha; # comenta. Relido quando o arquivo muda, sem reiniciar a API."""
    global _blocklist
    path: Path = settings.blocklist_file
    try:
        mtime = path.stat().st_mtime
    except OSError:
        return frozenset()
    if mtime != _blocklist[0]:
        lines = path.read_text(encoding="utf-8").splitlines()
        domains = {line.split("#", 1)[0].strip().lower().rstrip(".") for line in lines}
        _blocklist = (mtime, frozenset(domain for domain in domains if domain))
    return _blocklist[1]


def flagged_by_google(urls: list[str]) -> set[str]:
    """Os endereços marcados pela Safe Browsing. Sem chave ou com a API fora do ar, nenhum: não trava o painel."""
    if not settings.safe_browsing_api_key or not urls:
        return set()
    body = {
        "client": {"clientId": "url-shortener", "clientVersion": "1.0"},
        "threatInfo": {
            "threatTypes": THREATS,
            "platformTypes": ["ANY_PLATFORM"],
            "threatEntryTypes": ["URL"],
            "threatEntries": [{"url": url} for url in urls],
        },
    }
    try:
        response = httpx.post(SAFE_BROWSING_URL, params={"key": settings.safe_browsing_api_key}, json=body, timeout=5)
        response.raise_for_status()
    except httpx.HTTPError:
        logger.warning("Safe Browsing indisponível: o destino foi aceito sem essa verificação", exc_info=True)
        return set()
    return {match["threat"]["url"] for match in response.json().get("matches", [])}


def problem(url: str, own: set[str]) -> str | None:
    """Por que o destino é recusado, ou None se pode ser usado. own: origens do próprio encurtador."""
    host = _host(url)
    if _origin(url) in own:
        return "O destino não pode ser outro link deste encurtador."
    if _matches(host, blocked_domains()):
        return "Este domínio não é permitido."
    if flagged_by_google([url]):
        return "Este endereço foi marcado como perigoso (malware ou golpe) pelo Google Safe Browsing."
    return None


def own_origins(request: Request) -> set[str]:
    """Onde ficam a interface e os links curtos. Atrás do Caddy, o Uvicorn já informa o domínio e o https."""
    urls = [settings.app_base_url, str(request.base_url), settings.short_url_base]
    return {_origin(url) for url in urls if url}


def check_destination(url: str, request: Request) -> None:
    """422 no formato da validação do FastAPI, para a interface mostrar o erro no campo da URL."""
    if reason := problem(url, own_origins(request)):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=[{"loc": ["body", "original_url"], "type": "value_error", "msg": f"Value error, {reason}"}],
        )


def find_unsafe_links(db: "Session") -> list[tuple["models.Link", str]]:
    """Links ativos cujo destino passou a ser bloqueado ou marcado pelo Google, com o motivo."""
    from sqlalchemy import select

    from app import models  # aqui: models importa database, que este módulo não precisa no início

    links = db.scalars(select(models.Link).where(models.Link.is_active)).all()
    domains = blocked_domains()
    unsafe = [(link, "domínio bloqueado") for link in links if _matches(_host(link.original_url), domains)]
    remaining = [link for link in links if link not in {found for found, _ in unsafe}]
    for start in range(0, len(remaining), 500):  # limite da Safe Browsing por consulta
        batch = remaining[start : start + 500]
        flagged = flagged_by_google(list({link.original_url for link in batch}))
        unsafe += [(link, "marcado pelo Google Safe Browsing") for link in batch if link.original_url in flagged]
    return unsafe
