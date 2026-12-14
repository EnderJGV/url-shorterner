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
    # Sem o sal, o hash dos visitantes não pode mais ser refeito a partir de um IP
    db.execute(delete(models.DailySalt).where(models.DailySalt.day < now.date() - timedelta(days=2)))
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


ALERT_TEXT = {
    "clicks_over": ("/{code} passou de {threshold} acessos", "O link /{code} chegou a {clicks} acessos."),
    "expiring_soon": ("/{code} expira em breve", "O link /{code} expira em {expires}."),
}


def evaluate_alerts(db: Session) -> None:
    """Dispara os alertas cuja condição foi atingida, uma vez cada."""
    from sqlalchemy import select

    from app import mailer
    from app.webhooks import emit

    now = datetime.now(timezone.utc)
    rows = db.execute(
        select(models.Alert, models.Link)
        .join(models.Link, models.Link.id == models.Alert.link_id)
        .where(models.Alert.fired_at.is_(None), models.Link.deleted_at.is_(None))
    ).all()
    for alert, link in rows:
        if alert.kind == "clicks_over":
            due = link.click_count >= alert.threshold
        else:
            due = link.expires_at is not None and now < link.expires_at <= now + timedelta(hours=alert.threshold)
        if not due:
            continue
        alert.fired_at = now
        expires = link.expires_at.strftime("%d/%m/%Y %H:%M UTC") if link.expires_at else ""
        subject, body = (
            text_.format(code=link.code, threshold=alert.threshold, clicks=link.click_count, expires=expires)
            for text_ in ALERT_TEXT[alert.kind]
        )
        if alert.channel == "webhook":
            emit(db, alert.workspace_id, "alert.fired", {
                "kind": alert.kind, "threshold": alert.threshold, "code": link.code,
                "clicks": link.click_count, "expires_at": link.expires_at.isoformat() if link.expires_at else None,
            })
        elif alert.created_by and (user := db.get(models.User, alert.created_by)):
            mailer.send_alert(user.email, subject, body)
    db.commit()


def weekly_reports(db: Session) -> None:
    """Toda segunda, a partir das 8h no fuso de cada pessoa, o resumo dos 7 dias anteriores."""
    from zoneinfo import ZoneInfo

    from sqlalchemy import select

    from app import mailer, stats

    now = datetime.now(timezone.utc)
    rows = db.execute(
        select(models.Membership, models.User, models.Workspace)
        .join(models.User, models.User.id == models.Membership.user_id)
        .join(models.Workspace, models.Workspace.id == models.Membership.workspace_id)
        .where(models.Membership.weekly_report)
    ).all()
    for membership, user, workspace in rows:
        tz = ZoneInfo(user.timezone)
        local = now.astimezone(tz)
        if local.isoweekday() != 1 or local.hour < 8:
            continue
        monday = local.replace(hour=0, minute=0, second=0, microsecond=0)
        if membership.last_report_at and membership.last_report_at >= monday:
            continue  # já enviado nesta semana
        period = stats.Period(monday.date() - timedelta(days=7), monday.date() - timedelta(days=1), tz)
        data = stats.get_stats(db, period, workspace.id)
        top = stats.get_top_links(db, period, workspace.id)
        change = ""
        if data["previous_total"]:
            percent = round((data["period_total"] - data["previous_total"]) / data["previous_total"] * 100)
            change = f" ({'+' if percent >= 0 else ''}{percent}% em relação à semana anterior)"
        lines = [
            f"Acessos: {data['period_total']}{change}",
            f"Visitantes únicos por dia, somados: {data['unique_visitors']}",
        ]
        if top:
            lines.append("\nLinks mais acessados:")
            lines += [f"  /{item['code']}: {item['clicks']}" for item in top]
        mailer.send_weekly_report(user.email, user.name, workspace.name, "\n".join(lines))
        membership.last_report_at = now
    db.commit()


# (intervalo, tarefa). Tarefas de outras etapas entram aqui
PERIODIC: list[tuple[timedelta, Callable[[Session], None]]] = [
    (timedelta(hours=1), cleanup),
    (timedelta(days=1), pause_unsafe_links),
    (timedelta(minutes=10), verify_domains),
    (timedelta(hours=6), purge_trash),
    (timedelta(minutes=5), evaluate_alerts),
    (timedelta(minutes=30), weekly_reports),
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
    from app.observability import setup_logging

    setup_logging()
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
