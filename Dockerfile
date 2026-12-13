# Duas imagens a partir deste arquivo:
#   --target api  API (FastAPI + Uvicorn)
#   --target web  Caddy com a interface já compilada, HTTPS automático e proxy para a API

# ---- Interface ----
FROM node:22-alpine AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- API ----
FROM python:3.15-slim AS api
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PATH="/app/.venv/bin:$PATH" \
    PYTHONPATH=/app/src \
    PYTHONUNBUFFERED=1
WORKDIR /app

# Dependências primeiro: mudar o código não refaz esta camada
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --locked --no-dev --no-install-project

COPY alembic.ini ./
COPY migrations/ migrations/
COPY scripts/ scripts/
COPY src/ src/

RUN useradd --system --uid 1000 app && mkdir -p data && chown app data
USER app

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4)"
# As migrações rodam ao iniciar. Com vários workers, uma trava no banco faz cada um esperar o anterior
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]

# ---- Site ----
FROM caddy:2-alpine AS web
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=frontend /frontend/dist /srv
