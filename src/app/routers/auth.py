"""Conta: criar, entrar, sair e saber quem está conectado."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from sqlalchemy import exists, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import mailer, models, schemas
from app.auth import (
    CurrentUser,
    check_password,
    create_user_token,
    end_all_sessions,
    end_session,
    hash_password,
    start_session,
    use_user_token,
)
from app.config import settings
from app.database import get_db
from app.ratelimit import client_ip, hit, reset

router = APIRouter(prefix="/api/auth", tags=["Conta"])

# Número qualquer, só para identificar a trava da criação de contas
SIGNUP_LOCK = 7_203_115

LOGIN_WINDOW = timedelta(minutes=15)
LOGIN_LIMIT_PER_ACCOUNT = 5  # por IP e e-mail: segura quem tenta adivinhar uma senha
LOGIN_LIMIT_PER_IP = 20  # segura quem testa muitos e-mails
SIGNUP_WINDOW = timedelta(hours=1)
SIGNUP_LIMIT_PER_IP = 5
EMAIL_WINDOW = timedelta(hours=1)
EMAIL_LIMIT = 3  # e-mails de senha ou confirmação por hora, para não virar spam
RESET_DURATION = timedelta(hours=1)
VERIFY_DURATION = timedelta(days=7)
INVALID_LINK = "Este link é inválido ou já expirou. Peça um novo."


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
def register(
    payload: schemas.Register,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """Cria a conta, já entra nela e envia o e-mail de confirmação."""
    if not settings.allow_signup:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Novas contas estão desativadas.")
    hit(f"register:{client_ip(request)}", SIGNUP_LIMIT_PER_IP, SIGNUP_WINDOW)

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
    token = create_user_token(user, "verify_email", VERIFY_DURATION, db)
    start_session(user, response, db)  # grava também o token
    background_tasks.add_task(mailer.send_email_verification, user.email, user.name, token)
    return user


@router.post("/login", response_model=schemas.UserResponse)
def login(payload: schemas.Login, request: Request, response: Response, db: Session = Depends(get_db)):
    """Depois de 5 senhas erradas para o mesmo e-mail, espere 15 minutos."""
    ip = client_ip(request)
    account_key = f"login:{ip}:{payload.email}"
    hit(f"login-ip:{ip}", LOGIN_LIMIT_PER_IP, LOGIN_WINDOW)
    hit(account_key, LOGIN_LIMIT_PER_ACCOUNT, LOGIN_WINDOW)
    user = db.scalar(select(models.User).where(models.User.email == payload.email))
    if not check_password(user, payload.password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="E-mail ou senha incorretos.")
    reset(account_key)  # acertou: as tentativas erradas deixam de contar
    start_session(user, response, db)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    end_session(request, response, db)


@router.get("/me", response_model=schemas.UserResponse)
def me(user: CurrentUser):
    return user


@router.patch("/me", response_model=schemas.UserResponse)
def update_me(payload: schemas.AccountUpdate, user: CurrentUser, db: Session = Depends(get_db)):
    """A interface envia o fuso do navegador, usado no horário do relatório semanal."""
    user.timezone = payload.timezone
    db.commit()
    return user


@router.post("/forgot-password", status_code=status.HTTP_204_NO_CONTENT)
def forgot_password(
    payload: schemas.ForgotPassword,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """Envia o link para criar uma nova senha. Responde igual se o e-mail não tem conta, para não revelar quem tem."""
    hit(f"forgot-ip:{client_ip(request)}", SIGNUP_LIMIT_PER_IP, EMAIL_WINDOW)
    hit(f"forgot:{payload.email}", EMAIL_LIMIT, EMAIL_WINDOW)
    user = db.scalar(select(models.User).where(models.User.email == payload.email))
    if user is None:
        return
    token = create_user_token(user, "reset_password", RESET_DURATION, db)
    db.commit()
    background_tasks.add_task(mailer.send_password_reset, user.email, user.name, token)


@router.post("/reset-password", response_model=schemas.UserResponse)
def reset_password(
    payload: schemas.ResetPassword, request: Request, response: Response, db: Session = Depends(get_db)
):
    """Troca a senha, desconecta todos os aparelhos e já entra com a nova."""
    hit(f"token-ip:{client_ip(request)}", LOGIN_LIMIT_PER_IP, LOGIN_WINDOW)
    user = use_user_token(payload.token, "reset_password", db)
    if user is None:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=INVALID_LINK)
    user.password_hash = hash_password(payload.password)
    # Quem recebeu o link no e-mail provou que o e-mail é seu
    user.email_verified_at = user.email_verified_at or datetime.now(timezone.utc)
    end_all_sessions(user, db)
    start_session(user, response, db)
    return user


@router.post("/verify-email", response_model=schemas.UserResponse)
def verify_email(payload: schemas.VerifyEmail, request: Request, db: Session = Depends(get_db)):
    """Confirma o e-mail. Não exige login: o link pode ser aberto em outro aparelho."""
    hit(f"token-ip:{client_ip(request)}", LOGIN_LIMIT_PER_IP, LOGIN_WINDOW)
    user = use_user_token(payload.token, "verify_email", db)
    if user is None:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=INVALID_LINK)
    user.email_verified_at = user.email_verified_at or datetime.now(timezone.utc)
    db.commit()
    return user


@router.post("/resend-verification", status_code=status.HTTP_204_NO_CONTENT)
def resend_verification(user: CurrentUser, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    if user.email_verified:
        return
    hit(f"verify:{user.id}", EMAIL_LIMIT, EMAIL_WINDOW)
    token = create_user_token(user, "verify_email", VERIFY_DURATION, db)
    db.commit()
    background_tasks.add_task(mailer.send_email_verification, user.email, user.name, token)
