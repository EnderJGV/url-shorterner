"""Webhooks: eventos gravados na mesma transação da mudança e entregues depois pelo worker."""
import hashlib
import hmac
import ipaddress
import json
import logging
import socket
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import urlsplit

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models
from app.config import settings

logger = logging.getLogger("uvicorn.error")

EVENTS = ("link.created", "link.updated", "link.deleted", "click.created", "alert.fired")
MAX_ATTEMPTS = 8  # espera 30 s, 1 min, 2 min... até umas 2 horas entre tentativas
MAX_FAILURES = 5  # entregas seguidas que desistiram antes de desativar o webhook
TIMEOUT = 10


def link_payload(link: models.Link) -> dict[str, Any]:
    return {
        "code": link.code,
        "original_url": link.original_url,
        "expires_at": link.expires_at.isoformat() if link.expires_at else None,
        "max_clicks": link.max_clicks,
        "is_active": link.is_active,
    }


def emit(db: Session, workspace_id: int, event: str, data: dict[str, Any]) -> None:
    """Põe o evento na fila de cada webhook ativo que o escolheu. Sai junto com o commit da mudança."""
    hooks = db.scalars(
        select(models.Webhook).where(models.Webhook.workspace_id == workspace_id, models.Webhook.active)
    )
    for hook in hooks:
        if event in hook.events:
            db.add(models.WebhookDelivery(
                webhook_id=hook.id,
                event=event,
                payload={"event": event, "created_at": datetime.now(timezone.utc).isoformat(), "data": data},
            ))


def sign(secret: str, body: bytes) -> str:
    return "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


def destination_problem(url: str) -> str | None:
    """Recusa endereços da rede interna: um webhook não pode virar porta para o servidor ou a nuvem."""
    if settings.allow_private_webhooks:
        return None
    host = urlsplit(url).hostname or ""
    try:
        addresses = {info[4][0] for info in socket.getaddrinfo(host, None)}
    except (socket.gaierror, UnicodeError):
        return "Não foi possível encontrar esse endereço."
    for address in addresses:
        ip = ipaddress.ip_address(address.split("%")[0])
        if not ip.is_global:
            return "O endereço precisa ser público: a rede interna não é permitida."
    return None


def _backoff(attempts: int) -> timedelta:
    return timedelta(seconds=30 * 2 ** (attempts - 1))


def deliver(db: Session, delivery: models.WebhookDelivery, hook: models.Webhook) -> None:
    """Uma tentativa. Atualiza a entrega e o webhook; quem chama faz o commit."""
    body = json.dumps(delivery.payload, separators=(",", ":")).encode()
    delivery.attempts += 1
    error = destination_problem(hook.url)
    status_code = None
    if error is None:
        try:
            response = httpx.post(
                hook.url,
                content=body,
                headers={
                    "Content-Type": "application/json",
                    "User-Agent": "url-shortener-webhooks",
                    "X-Webhook-Event": delivery.event,
                    "X-Webhook-Delivery": str(delivery.id),
                    "X-Signature": sign(hook.secret, body),
                },
                timeout=TIMEOUT,
                follow_redirects=False,
            )
            status_code = response.status_code
            if not response.is_success:
                error = f"Resposta {status_code}"
        except httpx.HTTPError as exc:
            error = f"{type(exc).__name__}: {exc}"[:300]

    delivery.last_status_code = status_code
    delivery.last_error = error
    if error is None:
        delivery.status = "delivered"
        hook.failures = 0
    elif delivery.attempts >= MAX_ATTEMPTS:
        delivery.status = "failed"
        hook.failures += 1
        if hook.failures >= MAX_FAILURES:
            hook.active = False
            logger.warning("Webhook %s desativado depois de %s entregas que falharam", hook.id, hook.failures)
    else:
        delivery.next_attempt_at = datetime.now(timezone.utc) + _backoff(delivery.attempts)


def deliver_pending(db: Session, limit: int = 20) -> int:
    """Entrega as que já podem ser tentadas. SKIP LOCKED: vários workers não pegam a mesma entrega."""
    rows = db.execute(
        select(models.WebhookDelivery, models.Webhook)
        .join(models.Webhook)
        .where(models.WebhookDelivery.status == "pending", models.WebhookDelivery.next_attempt_at <= datetime.now(timezone.utc))
        .order_by(models.WebhookDelivery.next_attempt_at)
        .limit(limit)
        .with_for_update(of=models.WebhookDelivery, skip_locked=True)
    ).all()
    for delivery, hook in rows:
        if not hook.active:
            delivery.status = "failed"
            delivery.last_error = "Webhook desativado"
            continue
        deliver(db, delivery, hook)
    db.commit()
    return len(rows)
