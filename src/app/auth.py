"""Senhas, sessões e quem está conectado."""
import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, Header, HTTPException, Query, Request, Response, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import ApiKey, Membership, User, UserSession, UserToken
from app.ratelimit import hit

COOKIE = "session"
SESSION_DURATION = timedelta(days=30)
API_LIMIT_PER_MINUTE = 300  # requisições do painel por conta

_hasher = PasswordHasher()
# Comparado quando o e-mail não existe, para a resposta demorar o mesmo e não revelar quem tem conta
_DUMMY_HASH = _hasher.hash(secrets.token_hex())


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def check_password(user: User | None, password: str) -> bool:
    try:
        _hasher.verify(user.password_hash if user else _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return user is not None


def hash_token(token: str) -> str:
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
    db.add(UserSession(token_hash=hash_token(token), user_id=user.id, expires_at=now + SESSION_DURATION))
    db.commit()
    response.set_cookie(COOKIE, token, max_age=int(SESSION_DURATION.total_seconds()), **_cookie_options())


def end_all_sessions(user: User, db: Session) -> None:
    """Desconecta a conta em todos os aparelhos, como depois de trocar a senha."""
    db.execute(delete(UserSession).where(UserSession.user_id == user.id))


def create_user_token(user: User, purpose: str, duration: timedelta, db: Session) -> str:
    """Novo link de uso único. Os anteriores com o mesmo propósito deixam de valer."""
    db.execute(delete(UserToken).where(UserToken.user_id == user.id, UserToken.purpose == purpose))
    token = secrets.token_urlsafe(32)
    db.add(UserToken(
        token_hash=hash_token(token), user_id=user.id, purpose=purpose,
        expires_at=datetime.now(timezone.utc) + duration,
    ))
    return token


def use_user_token(token: str, purpose: str, db: Session) -> User | None:
    """Consome o link: válido uma única vez. None se não existe, venceu ou é de outro propósito."""
    stored = db.scalar(
        delete(UserToken)
        .where(UserToken.token_hash == hash_token(token), UserToken.purpose == purpose)
        .returning(UserToken)
    )
    if stored is None or stored.expires_at <= datetime.now(timezone.utc):
        return None
    return db.get(User, stored.user_id)


def end_session(request: Request, response: Response, db: Session) -> None:
    if token := request.cookies.get(COOKIE):
        db.execute(delete(UserSession).where(UserSession.token_hash == hash_token(token)))
        db.commit()
    response.delete_cookie(COOKIE, **_cookie_options())


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get(COOKIE)
    user = token and db.scalar(
        select(User)
        .join(UserSession)
        .where(
            UserSession.token_hash == hash_token(token),
            UserSession.expires_at > datetime.now(timezone.utc),
        )
    )
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Entre para continuar.")
    hit(f"user:{user.id}", API_LIMIT_PER_MINUTE, timedelta(minutes=1))
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


API_KEY_PREFIX = "us_"
_RANK = {"viewer": 0, "editor": 1, "owner": 2}


def _api_key(request: Request, db: Session) -> ApiKey | None:
    """A chave de Authorization: Bearer us_..., se houver. Chave inválida ou revogada: 401."""
    header = request.headers.get("authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token.startswith(API_KEY_PREFIX):
        return None
    key = db.scalar(select(ApiKey).where(ApiKey.token_hash == hash_token(token.strip()), ApiKey.revoked_at.is_(None)))
    if key is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Chave de API inválida ou revogada.")
    return key


def get_api_user(request: Request, db: Session = Depends(get_db)) -> User:
    """Login por cookie ou por chave de API. Só as rotas de links, acessos e atividade aceitam a chave."""
    key = _api_key(request, db)
    if key is None:
        return get_current_user(request, db)
    user = db.get(User, key.created_by) if key.created_by else None
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Chave de API inválida ou revogada.")
    hit(f"apikey:{key.id}", API_LIMIT_PER_MINUTE, timedelta(minutes=1))
    now = datetime.now(timezone.utc)
    if key.last_used_at is None or now - key.last_used_at > timedelta(minutes=1):
        key.last_used_at = now
        db.commit()
    request.state.api_key = key
    return user


ApiUser = Annotated[User, Depends(get_api_user)]


def get_membership(
    request: Request,
    user: ApiUser,
    db: Session = Depends(get_db),
    workspace_header: Annotated[int | None, Header(alias="X-Workspace-Id", include_in_schema=False)] = None,
    workspace: Annotated[int | None, Query(description="Espaço, para links baixados pelo navegador")] = None,
) -> Membership:
    """O espaço escolhido no cabeçalho X-Workspace-Id (ou em ?workspace=). Sem ele, o primeiro da conta.

    Com chave de API, o espaço é o da chave, e o papel é o menor entre o da chave e o de quem a criou.
    """
    key: ApiKey | None = getattr(request.state, "api_key", None)
    chosen = key.workspace_id if key else (workspace_header if workspace_header is not None else workspace)
    query = select(Membership).where(Membership.user_id == user.id)
    if chosen is not None:
        query = query.where(Membership.workspace_id == chosen)
    membership = db.scalar(query.order_by(Membership.workspace_id).limit(1))
    if membership is None:
        # Também quando o espaço existe mas é de outra pessoa: não revela que ele existe
        if key:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Chave de API inválida ou revogada.")
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Você não participa deste espaço.")
    if key:
        role = min(key.role, membership.role, key=_RANK.__getitem__)
        return Membership(workspace_id=membership.workspace_id, user_id=user.id, role=role)
    return membership


CurrentMembership = Annotated[Membership, Depends(get_membership)]


def get_workspace_id(membership: CurrentMembership) -> int:
    return membership.workspace_id


WorkspaceId = Annotated[int, Depends(get_workspace_id)]

ROLES = ("owner", "editor", "viewer")


def get_editable_workspace_id(membership: CurrentMembership) -> int:
    """Para criar, editar ou excluir links: quem tem o papel de leitor só vê."""
    if membership.role == "viewer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Seu papel neste espaço só permite ver os links."
        )
    return membership.workspace_id


EditableWorkspaceId = Annotated[int, Depends(get_editable_workspace_id)]
