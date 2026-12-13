"""Tarefas em segundo plano: entrega de webhooks e limpezas periódicas.

Uso: uv run python -m app.worker   (no Docker, o serviço "worker" já roda isto)
Pode haver mais de um worker: as entregas não se repetem, e cada tarefa periódica roda em um só.
"""
import logging
import signal
import time
from collections.abc import Callable
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, text
from sqlalchemy.orm import Session

from app import models
from app.database import SessionLocal
from app.webhooks import deliver_pending

logger = logging.getLogger("worker")

# Número qualquer, só para identificar a trava das tarefas periódicas
PERIODIC_LOCK = 7_203_116
KEEP_DELIVERIES = timedelta(days=30)
TRASH_DAYS = timedelta(days=30)


def cleanup(db: Session) -> None:
    """Apaga o que já venceu: sessões, links de e-mail, convites, limites e entregas antigas."""
    now = datetime.now(timezone.utc)
    db.execute(delete(models.UserSession).where(models.UserSession.expires_at <= now))
    db.execute(delete(models.UserToken).where(models.UserToken.expires_at <= now))
    db.execute(delete(models.Invite).where(models.Invite.expires_at <= now))
    db.execute(delete(models.RateLimit).where(models.RateLimit.window_start < now - timedelta(days=1)))
    db.execute(
        delete(models.WebhookDelivery).where(
            models.WebhookDelivery.status != "pending", models.WebhookDelivery.created_at < now - KEEP_DELIVERIES
        )
    )
    db.commit()


def pause_unsafe_links(db: Session) -> None:
    from app.safety import find_unsafe_links

    unsafe = find_unsafe_links(db)
    for link, reason in unsafe:
        logger.warning("Link /%s pausado: %s (%s)", link.code, link.original_url, reason)
        link.is_active = False
    db.commit()


def verify_domains(db: Session) -> None:
    """Confere o TXT dos domínios ainda não verificados, cadastrados nos últimos 7 dias."""
    from sqlalchemy import select

    from app.domains import has_txt_record

    week_ago = datetime.now(timezone.utc) - timedelta(days=7)
    pending = db.scalars(
        select(models.Domain).where(models.Domain.verified_at.is_(None), models.Domain.created_at > week_ago)
    )
    for domain in pending:
        if has_txt_record(domain):
            domain.verified_at = datetime.now(timezone.utc)
            logger.info("Domínio %s verificado", domain.hostname)
    db.commit()


def purge_trash(db: Session) -> None:
    """Apaga de vez os links que estão há mais de 30 dias na lixeira, com os acessos."""
    limit = datetime.now(timezone.utc) - TRASH_DAYS
    db.execute(delete(models.Link).where(models.Link.deleted_at < limit))
    db.commit()


# (intervalo, tarefa). Tarefas de outras etapas entram aqui
PERIODIC: list[tuple[timedelta, Callable[[Session], None]]] = [
    (timedelta(hours=1), cleanup),
    (timedelta(days=1), pause_unsafe_links),
    (timedelta(minutes=10), verify_domains),
    (timedelta(hours=6), purge_trash),
]


def run_periodic(last_run: dict[str, datetime]) -> None:
    now = datetime.now(timezone.utc)
    due = [(name, task) for interval, task in PERIODIC if now - last_run.get(name := task.__name__, datetime.min.replace(tzinfo=timezone.utc)) >= interval]
    if not due:
        return
    with SessionLocal() as db:
        if not db.scalar(text("SELECT pg_try_advisory_lock(:id)"), {"id": PERIODIC_LOCK}):
            return  # outro worker está cuidando
        try:
            for name, task in due:
                try:
                    task(db)
                except Exception:
                    db.rollback()
                    logger.exception("A tarefa %s falhou", name)
                last_run[name] = now
        finally:
            db.execute(text("SELECT pg_advisory_unlock(:id)"), {"id": PERIODIC_LOCK})
            db.commit()


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    running = True

    def stop(*_):
        nonlocal running
        running = False

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    logger.info("Worker iniciado")
    last_run: dict[str, datetime] = {}
    while running:
        try:
            run_periodic(last_run)
            with SessionLocal() as db:
                delivered = deliver_pending(db)
        except Exception:
            logger.exception("Erro no worker; tentando de novo em instantes")
            delivered = 0
        if not delivered:
            time.sleep(2)
    logger.info("Worker encerrado")


if __name__ == "__main__":
    main()
