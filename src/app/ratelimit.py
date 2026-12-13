"""Limite de requisições por janela de tempo, contado no PostgreSQL para valer entre todos os processos da API."""
import random
from datetime import timedelta

from fastapi import HTTPException, Request, status
from sqlalchemy import text

from app.config import settings
from app.database import engine

# Conta e, se a janela já passou, recomeça do zero. Uma única instrução: dois acessos juntos não se perdem
_HIT = text("""
    INSERT INTO rate_limits (key, window_start, count) VALUES (:key, now(), 1)
    ON CONFLICT (key) DO UPDATE SET
        window_start = CASE WHEN rate_limits.window_start <= now() - make_interval(secs => :window)
                       THEN now() ELSE rate_limits.window_start END,
        count = CASE WHEN rate_limits.window_start <= now() - make_interval(secs => :window)
                THEN 1 ELSE rate_limits.count + 1 END
    RETURNING count, ceil(extract(epoch FROM window_start + make_interval(secs => :window) - now()))::int
""")
# A maior janela usada é de 1 hora: o que passou de 1 dia já não serve para nada
_CLEANUP = text("DELETE FROM rate_limits WHERE window_start < now() - interval '1 day'")


def client_ip(request: Request) -> str:
    # Atrás do Caddy, o Uvicorn já troca pelo IP de quem acessa (FORWARDED_ALLOW_IPS)
    return request.client.host if request.client else "desconhecido"


def hit(key: str, limit: int, window: timedelta) -> None:
    """Conta uma tentativa. Passou do limite: 429 com o tempo de espera em Retry-After."""
    if not settings.rate_limit_enabled:
        return
    # Conexão própria: a contagem fica gravada mesmo que a requisição dê erro depois
    with engine.begin() as conn:
        count, retry_after = conn.execute(_HIT, {"key": key, "window": window.total_seconds()}).one()
        if random.random() < 0.01:
            conn.execute(_CLEANUP)
    if count > limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas. Espere um pouco e tente de novo.",
            headers={"Retry-After": str(max(retry_after, 1))},
        )


def reset(key: str) -> None:
    with engine.begin() as conn:
        conn.execute(text("DELETE FROM rate_limits WHERE key = :key"), {"key": key})
