"""Logs em JSON com um request_id por requisição e métricas no formato do Prometheus."""
import json
import logging
import secrets
import time
from contextvars import ContextVar

from fastapi import FastAPI, Header, HTTPException, Request, Response, status
from prometheus_client import CONTENT_TYPE_LATEST, Counter, Gauge, Histogram, generate_latest

from app.config import settings

request_id: ContextVar[str] = ContextVar("request_id", default="-")

REQUESTS = Histogram(
    "http_request_duration_seconds", "Tempo de resposta", ["method", "route", "status"],
    buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5),
)
REDIRECTS = Counter("shortener_redirects_total", "Acessos a links curtos, pelo resultado", ["result"])
WEBHOOK_QUEUE = Gauge("shortener_webhook_queue", "Entregas de webhook esperando na fila")


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        entry = {
            "time": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "request_id": request_id.get(),
        }
        if record.exc_info:
            entry["error"] = self.formatException(record.exc_info)
        return json.dumps(entry, ensure_ascii=False)


def setup_logging() -> None:
    """LOG_FORMAT=json troca o log do Uvicorn e da aplicação por uma linha JSON por evento."""
    if settings.log_format != "json":
        return
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    for name in ("uvicorn", "uvicorn.error", "uvicorn.access", "worker", ""):
        logger = logging.getLogger(name)
        logger.handlers = [handler]
        logger.propagate = False


def install(app: FastAPI) -> None:
    @app.middleware("http")
    async def observe(request: Request, call_next):
        # Aceita o id do proxy, para seguir a mesma requisição nos dois logs
        token = request_id.set(request.headers.get("x-request-id", "")[:64] or secrets.token_hex(8))
        started = time.perf_counter()
        response = await call_next(request)
        route = request.scope.get("route")
        REQUESTS.labels(request.method, getattr(route, "path", "outra"), str(response.status_code)).observe(
            time.perf_counter() - started
        )
        if getattr(route, "path", None) == "/{code}" and request.method == "GET":
            REDIRECTS.labels(_result(response.status_code)).inc()
        response.headers["X-Request-Id"] = request_id.get()
        request_id.reset(token)
        return response

    @app.get("/metrics", include_in_schema=False)
    def metrics(authorization: str = Header(default="")):
        """Só com METRICS_TOKEN definido, e com Authorization: Bearer <token>."""
        if not settings.metrics_token or not secrets.compare_digest(authorization, f"Bearer {settings.metrics_token}"):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
        from sqlalchemy import func, select

        from app import models
        from app.database import SessionLocal

        with SessionLocal() as db:
            WEBHOOK_QUEUE.set(db.scalar(select(func.count()).where(models.WebhookDelivery.status == "pending")))
        return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)


def _result(status_code: int) -> str:
    return {301: "redirect", 302: "redirect", 303: "redirect", 307: "redirect", 308: "redirect", 200: "page",
            401: "password", 404: "not_found", 410: "unavailable", 429: "rate_limited"}.get(status_code, "other")
