"""Conta: criar, entrar, sair e saber quem está conectado."""
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import exists, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas
from app.auth import CurrentUser, check_password, end_session, hash_password, start_session
from app.config import settings
from app.database import get_db

router = APIRouter(prefix="/api/auth", tags=["Conta"])

# Número qualquer, só para identificar a trava da criação de contas
SIGNUP_LOCK = 7_203_115


def _join_workspace(user: models.User, db: Session) -> None:
    """Quem cria a primeira conta recebe os links de antes do login. Os demais começam do zero."""
    # Uma conta por vez, para duas não receberem o mesmo espaço
    db.execute(text("SELECT pg_advisory_xact_lock(:id)"), {"id": SIGNUP_LOCK})
    has_member = exists().where(models.Membership.workspace_id == models.Workspace.id)
    workspace = db.scalar(select(models.Workspace).where(~has_member).limit(1))
    if workspace is None:
        workspace = models.Workspace()
        db.add(workspace)
    workspace.name = user.name
    db.flush()
    db.add(models.Membership(workspace_id=workspace.id, user_id=user.id))


@router.post("/register", response_model=schemas.UserResponse, status_code=status.HTTP_201_CREATED)
def register(payload: schemas.Register, response: Response, db: Session = Depends(get_db)):
    """Cria a conta e já entra nela."""
    if not settings.allow_signup:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Novas contas estão desativadas.")

    user = models.User(
        email=payload.email, name=payload.name, password_hash=hash_password(payload.password)
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Já existe uma conta com este e-mail."
        )
    _join_workspace(user, db)
    start_session(user, response, db)
    return user


@router.post("/login", response_model=schemas.UserResponse)
def login(payload: schemas.Login, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(models.User).where(models.User.email == payload.email))
    if not check_password(user, payload.password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="E-mail ou senha incorretos.")
    start_session(user, response, db)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    end_session(request, response, db)


@router.get("/me", response_model=schemas.UserResponse)
def me(user: CurrentUser):
    return user
