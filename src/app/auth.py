"""Senhas, sessões e quem está conectado."""
import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import Membership, User, UserSession
from app.ratelimit import hit

COOKIE = "session"
SESSION_DURATION = timedelta(days=30)
API_LIMIT_PER_MINUTE = 300  # requisições do painel por conta

_hasher = PasswordHasher()
# Comparado quando o e-mail não existe, para a resposta demorar o mesmo e não revelar quem tem conta
_DUMMY_HASH = _hasher.hash(secrets.token_hex())


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def check_password(user: User | None, password: str) -> bool:
    try:
        _hasher.verify(user.password_hash if user else _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return user is not None


def _hash_token(token: str) -> str:
    # SHA-256 basta: o token já é aleatório, diferente de uma senha
    return hashlib.sha256(token.encode()).hexdigest()


def _cookie_options() -> dict:
    # Só /api: o cookie nunca acompanha os links curtos.
    # SameSite=Lax: outros sites não conseguem criar, editar ou excluir usando o seu login.
    return {"path": "/api", "httponly": True, "samesite": "lax", "secure": settings.cookie_secure}


def start_session(user: User, response: Response, db: Session) -> None:
    now = datetime.now(timezone.utc)
    db.execute(delete(UserSession).where(UserSession.user_id == user.id, UserSession.expires_at <= now))
    token = secrets.token_urlsafe(32)
    db.add(UserSession(token_hash=_hash_token(token), user_id=user.id, expires_at=now + SESSION_DURATION))
    db.commit()
    response.set_cookie(COOKIE, token, max_age=int(SESSION_DURATION.total_seconds()), **_cookie_options())


def end_session(request: Request, response: Response, db: Session) -> None:
    if token := request.cookies.get(COOKIE):
        db.execute(delete(UserSession).where(UserSession.token_hash == _hash_token(token)))
        db.commit()
    response.delete_cookie(COOKIE, **_cookie_options())


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get(COOKIE)
    user = token and db.scalar(
        select(User)
        .join(UserSession)
        .where(
            UserSession.token_hash == _hash_token(token),
            UserSession.expires_at > datetime.now(timezone.utc),
        )
    )
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Entre para continuar.")
    hit(f"user:{user.id}", API_LIMIT_PER_MINUTE, timedelta(minutes=1))
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_workspace_id(user: CurrentUser, db: Session = Depends(get_db)) -> int:
    # Por enquanto cada conta tem um único espaço
    return db.scalars(
        select(Membership.workspace_id)
        .where(Membership.user_id == user.id)
        .order_by(Membership.workspace_id)
        .limit(1)
    ).one()


WorkspaceId = Annotated[int, Depends(get_workspace_id)]
