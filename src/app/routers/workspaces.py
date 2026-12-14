"""Espaços: cada um tem os próprios links. Uma conta pode participar de vários."""
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased

from app import domains, mailer, models, schemas, webhooks
from app.audit import audit
from app.auth import API_KEY_PREFIX, CurrentUser, hash_token
from app.config import settings
from app.database import get_db
from app.ratelimit import client_ip, hit

router = APIRouter(prefix="/api/workspaces", tags=["Espaços"])


def _summaries(db: Session, user: models.User, workspace_id: int | None = None) -> list[schemas.WorkspaceResponse]:
    others = aliased(models.Membership)
    members = (
        select(func.count()).select_from(others).where(others.workspace_id == models.Workspace.id).scalar_subquery()
    )
    links = (
        select(func.count()).select_from(models.Link).where(models.Link.workspace_id == models.Workspace.id).scalar_subquery()
    )
    query = (
        select(models.Workspace, models.Membership.role, members, links, models.Membership.weekly_report)
        .join(models.Membership)
        .where(models.Membership.user_id == user.id)
        .order_by(models.Workspace.id)
    )
    if workspace_id is not None:
        query = query.where(models.Workspace.id == workspace_id)
    return [
        schemas.WorkspaceResponse(
            id=workspace.id, name=workspace.name, role=role, members=member_count, links=link_count, weekly_report=report
        )
        for workspace, role, member_count, link_count, report in db.execute(query)
    ]


def get_own_membership(workspace_id: int, user: models.User, db: Session) -> models.Membership:
    membership = db.get(models.Membership, (workspace_id, user.id))
    if membership is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Espaço não encontrado")
    return membership


def require_owner(membership: models.Membership) -> None:
    if membership.role != "owner":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Só quem é dono do espaço pode fazer isso.")


@router.get("", response_model=list[schemas.WorkspaceResponse])
def list_workspaces(user: CurrentUser, db: Session = Depends(get_db)):
    """Os espaços de que você participa, com o seu papel em cada um."""
    return _summaries(db, user)


@router.post("", response_model=schemas.WorkspaceResponse, status_code=status.HTTP_201_CREATED)
def create_workspace(payload: schemas.WorkspaceCreate, user: CurrentUser, db: Session = Depends(get_db)):
    workspace = models.Workspace(name=payload.name)
    db.add(workspace)
    db.flush()
    db.add(models.Membership(workspace_id=workspace.id, user_id=user.id, role="owner"))
    db.commit()
    return _summaries(db, user, workspace.id)[0]


@router.patch("/{workspace_id}", response_model=schemas.WorkspaceResponse)
def rename_workspace(
    workspace_id: int, payload: schemas.WorkspaceUpdate, user: CurrentUser, db: Session = Depends(get_db)
):
    require_owner(get_own_membership(workspace_id, user, db))
    db.get(models.Workspace, workspace_id).name = payload.name
    audit(db, workspace_id, user, "workspace.renamed", name=payload.name)
    db.commit()
    return _summaries(db, user, workspace_id)[0]


@router.delete("/{workspace_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workspace(workspace_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Exclui o espaço com todos os links e acessos. Não dá para desfazer, nem excluir o seu único espaço."""
    require_owner(get_own_membership(workspace_id, user, db))
    count = db.scalar(select(func.count()).where(models.Membership.user_id == user.id))
    if count <= 1:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Este é o seu único espaço. Crie outro antes.")
    # Os acessos saem junto, pelo ON DELETE CASCADE de click_logs
    db.execute(delete(models.Link).where(models.Link.workspace_id == workspace_id))
    db.execute(delete(models.Workspace).where(models.Workspace.id == workspace_id))
    db.commit()


# ---- Equipe ----

INVITE_DURATION = timedelta(days=7)
INVITE_LIMIT = 20  # convites por hora, por conta


def _owners(db: Session, workspace_id: int) -> int:
    return db.scalar(
        select(func.count()).where(models.Membership.workspace_id == workspace_id, models.Membership.role == "owner")
    )


@router.get("/{workspace_id}/members", response_model=schemas.TeamResponse)
def list_team(workspace_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Quem participa do espaço e os convites ainda não aceitos."""
    get_own_membership(workspace_id, user, db)
    members = db.execute(
        select(models.User, models.Membership.role)
        .join(models.Membership)
        .where(models.Membership.workspace_id == workspace_id)
        .order_by(models.User.name, models.User.id)
    )
    invites = db.scalars(
        select(models.Invite)
        .where(models.Invite.workspace_id == workspace_id, models.Invite.expires_at > datetime.now(timezone.utc))
        .order_by(models.Invite.created_at)
    )
    return schemas.TeamResponse(
        members=[
            schemas.MemberResponse(user_id=member.id, name=member.name, email=member.email, role=role)
            for member, role in members
        ],
        invites=[schemas.InviteResponse.model_validate(invite) for invite in invites],
    )


@router.post("/{workspace_id}/invites", response_model=schemas.InviteResponse, status_code=status.HTTP_201_CREATED)
def invite(
    workspace_id: int,
    payload: schemas.InviteCreate,
    user: CurrentUser,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """Envia o convite por e-mail. Convidar de novo o mesmo e-mail troca o convite anterior."""
    require_owner(get_own_membership(workspace_id, user, db))
    hit(f"invite:{user.id}", INVITE_LIMIT, timedelta(hours=1))
    already = db.scalar(
        select(models.Membership)
        .join(models.User)
        .where(models.Membership.workspace_id == workspace_id, models.User.email == payload.email)
    )
    if already:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Essa pessoa já participa do espaço.")
    db.execute(
        delete(models.Invite).where(models.Invite.workspace_id == workspace_id, models.Invite.email == payload.email)
    )
    token = secrets.token_urlsafe(32)
    created = models.Invite(
        token_hash=hash_token(token),
        workspace_id=workspace_id,
        email=payload.email,
        role=payload.role,
        invited_by=user.id,
        expires_at=datetime.now(timezone.utc) + INVITE_DURATION,
    )
    db.add(created)
    audit(db, workspace_id, user, "member.invited", email=payload.email, role=payload.role)
    db.commit()
    workspace = db.get(models.Workspace, workspace_id)
    background_tasks.add_task(mailer.send_invite, payload.email, user.name, workspace.name, token)
    return created


@router.delete("/{workspace_id}/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_invite(workspace_id: int, invite_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    require_owner(get_own_membership(workspace_id, user, db))
    db.execute(
        delete(models.Invite).where(models.Invite.id == invite_id, models.Invite.workspace_id == workspace_id)
    )
    db.commit()


@router.patch("/{workspace_id}/members/{user_id}", response_model=schemas.MemberResponse)
def change_role(
    workspace_id: int, user_id: int, payload: schemas.RoleUpdate, user: CurrentUser, db: Session = Depends(get_db)
):
    require_owner(get_own_membership(workspace_id, user, db))
    member = db.get(models.Membership, (workspace_id, user_id))
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Essa pessoa não participa do espaço.")
    if member.role == "owner" and payload.role != "owner" and _owners(db, workspace_id) == 1:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="O espaço precisa de pelo menos um dono.")
    member.role = payload.role
    person = db.get(models.User, user_id)
    audit(db, workspace_id, user, "member.role_changed", name=person.name, role=payload.role)
    db.commit()
    return schemas.MemberResponse(user_id=person.id, name=person.name, email=person.email, role=member.role)


@router.delete("/{workspace_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(workspace_id: int, user_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Quem é dono remove outras pessoas. Qualquer pessoa pode sair do espaço, removendo a si mesma."""
    own = get_own_membership(workspace_id, user, db)
    if user_id != user.id:
        require_owner(own)
    member = db.get(models.Membership, (workspace_id, user_id))
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Essa pessoa não participa do espaço.")
    if member.role == "owner" and _owners(db, workspace_id) == 1:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="O espaço precisa de pelo menos um dono.")
    if db.scalar(select(func.count()).where(models.Membership.user_id == user_id)) == 1:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Este é o único espaço dessa conta. Crie outro antes de sair."
        )
    if user_id == user.id:
        audit(db, workspace_id, user, "member.left")
    else:
        audit(db, workspace_id, user, "member.removed", name=db.get(models.User, user_id).name)
    db.delete(member)
    db.commit()


invites_router = APIRouter(prefix="/api/invites", tags=["Espaços"])


def _find_invite(token: str, db: Session) -> models.Invite:
    found = db.scalar(select(models.Invite).where(models.Invite.token_hash == hash_token(token)))
    if found is None or found.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Este convite é inválido ou já expirou.")
    return found


@invites_router.get("/{token}", response_model=schemas.InvitePreview)
def preview_invite(token: str, request: Request, db: Session = Depends(get_db)):
    """Para a página do convite mostrar o espaço antes de entrar. Não exige login."""
    hit(f"token-ip:{client_ip(request)}", 20, timedelta(minutes=15))
    found = _find_invite(token, db)
    inviter = db.get(models.User, found.invited_by) if found.invited_by else None
    return schemas.InvitePreview(
        workspace=db.get(models.Workspace, found.workspace_id).name,
        invited_by=inviter.name if inviter else None,
        email=found.email,
        role=found.role,
    )


@invites_router.post("/accept", response_model=schemas.WorkspaceResponse)
def accept_invite(payload: schemas.InviteAccept, user: CurrentUser, db: Session = Depends(get_db)):
    found = _find_invite(payload.token, db)
    if found.email != user.email:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Este convite é para {found.email}. Entre com essa conta para aceitar.",
        )
    if db.get(models.Membership, (found.workspace_id, user.id)) is None:
        db.add(models.Membership(workspace_id=found.workspace_id, user_id=user.id, role=found.role))
        audit(db, found.workspace_id, user, "member.joined", role=found.role)
    # O e-mail chegou: está confirmado
    user.email_verified_at = user.email_verified_at or datetime.now(timezone.utc)
    workspace_id = found.workspace_id
    db.delete(found)
    db.commit()
    return _summaries(db, user, workspace_id)[0]


# ---- Chaves de API ----


@router.get("/{workspace_id}/api-keys", response_model=list[schemas.ApiKeyResponse])
def list_api_keys(workspace_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    require_owner(get_own_membership(workspace_id, user, db))
    keys = db.execute(
        select(models.ApiKey, models.User.name)
        .outerjoin(models.User, models.User.id == models.ApiKey.created_by)
        .where(models.ApiKey.workspace_id == workspace_id, models.ApiKey.revoked_at.is_(None))
        .order_by(models.ApiKey.id)
    )
    return [schemas.ApiKeyResponse.from_key(key, name) for key, name in keys]


@router.post("/{workspace_id}/api-keys", response_model=schemas.ApiKeyCreated, status_code=status.HTTP_201_CREATED)
def create_api_key(
    workspace_id: int, payload: schemas.ApiKeyCreate, user: CurrentUser, db: Session = Depends(get_db)
):
    """A chave completa aparece só nesta resposta. Guarde-a em um lugar seguro."""
    require_owner(get_own_membership(workspace_id, user, db))
    prefix = secrets.token_hex(4)
    token = f"{API_KEY_PREFIX}{prefix}_{secrets.token_urlsafe(32)}"
    key = models.ApiKey(
        workspace_id=workspace_id,
        name=payload.name,
        prefix=f"{API_KEY_PREFIX}{prefix}",
        token_hash=hash_token(token),
        role=payload.role,
        created_by=user.id,
    )
    db.add(key)
    audit(db, workspace_id, user, "api_key.created", name=payload.name, role=payload.role)
    db.commit()
    return schemas.ApiKeyCreated(**schemas.ApiKeyResponse.from_key(key, user.name).model_dump(), token=token)


@router.delete("/{workspace_id}/api-keys/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_api_key(workspace_id: int, key_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    require_owner(get_own_membership(workspace_id, user, db))
    key = db.scalar(
        select(models.ApiKey).where(models.ApiKey.id == key_id, models.ApiKey.workspace_id == workspace_id)
    )
    if key is None or key.revoked_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chave não encontrada")
    key.revoked_at = datetime.now(timezone.utc)
    audit(db, workspace_id, user, "api_key.revoked", name=key.name)
    db.commit()


# ---- Webhooks ----


def _own_webhook(workspace_id: int, webhook_id: int, user: models.User, db: Session) -> models.Webhook:
    require_owner(get_own_membership(workspace_id, user, db))
    hook = db.scalar(
        select(models.Webhook).where(models.Webhook.id == webhook_id, models.Webhook.workspace_id == workspace_id)
    )
    if hook is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Webhook não encontrado")
    return hook


def _check_webhook_url(url: str) -> None:
    if problem := webhooks.destination_problem(url):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=[{"loc": ["body", "url"], "type": "value_error", "msg": f"Value error, {problem}"}],
        )


@router.get("/{workspace_id}/webhooks", response_model=list[schemas.WebhookResponse])
def list_webhooks(workspace_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    require_owner(get_own_membership(workspace_id, user, db))
    return db.scalars(
        select(models.Webhook).where(models.Webhook.workspace_id == workspace_id).order_by(models.Webhook.id)
    ).all()


@router.post("/{workspace_id}/webhooks", response_model=schemas.WebhookCreated, status_code=status.HTTP_201_CREATED)
def create_webhook(
    workspace_id: int, payload: schemas.WebhookCreate, user: CurrentUser, db: Session = Depends(get_db)
):
    """O segredo, usado para conferir a assinatura X-Signature, aparece só nesta resposta."""
    require_owner(get_own_membership(workspace_id, user, db))
    _check_webhook_url(str(payload.url))
    hook = models.Webhook(
        workspace_id=workspace_id,
        url=str(payload.url),
        secret="whsec_" + secrets.token_urlsafe(24),
        events=sorted(set(payload.events)),
    )
    db.add(hook)
    audit(db, workspace_id, user, "webhook.created", url=hook.url)
    db.commit()
    return schemas.WebhookCreated.model_validate(hook, from_attributes=True)


@router.patch("/{workspace_id}/webhooks/{webhook_id}", response_model=schemas.WebhookResponse)
def update_webhook(
    workspace_id: int, webhook_id: int, payload: schemas.WebhookUpdate, user: CurrentUser, db: Session = Depends(get_db)
):
    """Reativar zera a contagem de falhas."""
    hook = _own_webhook(workspace_id, webhook_id, user, db)
    if payload.url is not None:
        _check_webhook_url(str(payload.url))
        hook.url = str(payload.url)
    if payload.events is not None:
        hook.events = sorted(set(payload.events))
    if payload.active is not None:
        hook.active = payload.active
        if payload.active:
            hook.failures = 0
    db.commit()
    return hook


@router.delete("/{workspace_id}/webhooks/{webhook_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_webhook(workspace_id: int, webhook_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    hook = _own_webhook(workspace_id, webhook_id, user, db)
    audit(db, workspace_id, user, "webhook.deleted", url=hook.url)
    db.delete(hook)
    db.commit()


@router.post("/{workspace_id}/webhooks/{webhook_id}/test", response_model=schemas.DeliveryResponse, status_code=status.HTTP_201_CREATED)
def test_webhook(workspace_id: int, webhook_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Envia um evento "ping" na hora e devolve o resultado."""
    hook = _own_webhook(workspace_id, webhook_id, user, db)
    delivery = models.WebhookDelivery(
        webhook_id=hook.id,
        event="ping",
        payload={"event": "ping", "created_at": datetime.now(timezone.utc).isoformat(), "data": {}},
        attempts=webhooks.MAX_ATTEMPTS - 1,  # um teste não fica tentando de novo
    )
    db.add(delivery)
    db.flush()
    # O teste não conta para desativar o webhook
    failures, active = hook.failures, hook.active
    webhooks.deliver(db, delivery, hook)
    hook.failures, hook.active = failures, active
    db.commit()
    return delivery


@router.get("/{workspace_id}/webhooks/{webhook_id}/deliveries", response_model=list[schemas.DeliveryResponse])
def list_deliveries(workspace_id: int, webhook_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """As 20 entregas mais recentes."""
    hook = _own_webhook(workspace_id, webhook_id, user, db)
    return db.scalars(
        select(models.WebhookDelivery)
        .where(models.WebhookDelivery.webhook_id == hook.id)
        .order_by(models.WebhookDelivery.id.desc())
        .limit(20)
    ).all()


# ---- Domínios próprios ----


def _domain_response(domain: models.Domain) -> schemas.DomainResponse:
    return schemas.DomainResponse(
        id=domain.id,
        hostname=domain.hostname,
        verified=domain.verified_at is not None,
        txt_name=domains.txt_name(domain),
        txt_value=domains.txt_value(domain),
        created_at=domain.created_at,
    )


def _own_domain(workspace_id: int, domain_id: int, user: models.User, db: Session) -> models.Domain:
    require_owner(get_own_membership(workspace_id, user, db))
    domain = db.scalar(
        select(models.Domain).where(models.Domain.id == domain_id, models.Domain.workspace_id == workspace_id)
    )
    if domain is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Domínio não encontrado")
    return domain


@router.get("/{workspace_id}/domains", response_model=list[schemas.DomainResponse])
def list_domains(workspace_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Todos podem ver, para escolher o domínio ao criar um link. Só quem é dono cadastra."""
    get_own_membership(workspace_id, user, db)
    found = db.scalars(select(models.Domain).where(models.Domain.workspace_id == workspace_id).order_by(models.Domain.hostname))
    return [_domain_response(domain) for domain in found]


@router.post("/{workspace_id}/domains", response_model=schemas.DomainResponse, status_code=status.HTTP_201_CREATED)
def add_domain(workspace_id: int, payload: schemas.DomainCreate, request: Request, user: CurrentUser, db: Session = Depends(get_db)):
    require_owner(get_own_membership(workspace_id, user, db))
    own = {request.url.hostname, urlsplit(settings.app_base_url).hostname}
    if payload.hostname in own:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Esse já é o domínio principal do encurtador.")
    domain = models.Domain(workspace_id=workspace_id, hostname=payload.hostname, verification_token=secrets.token_hex(16))
    db.add(domain)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Esse domínio já está cadastrado.")
    audit(db, workspace_id, user, "domain.added", hostname=domain.hostname)
    db.commit()
    return _domain_response(domain)


@router.post("/{workspace_id}/domains/{domain_id}/verify", response_model=schemas.DomainResponse)
def verify_domain(workspace_id: int, domain_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Confere o registro TXT agora. O worker também confere sozinho a cada 10 minutos."""
    domain = _own_domain(workspace_id, domain_id, user, db)
    if domain.verified_at is None:
        if not domains.has_txt_record(domain):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="O registro TXT ainda não apareceu. Depois de criá-lo, o DNS pode levar alguns minutos.",
            )
        domain.verified_at = datetime.now(timezone.utc)
        audit(db, workspace_id, user, "domain.verified", hostname=domain.hostname)
        db.commit()
    return _domain_response(domain)


@router.delete("/{workspace_id}/domains/{domain_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_domain(workspace_id: int, domain_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Os links do domínio continuam, no domínio principal."""
    domain = _own_domain(workspace_id, domain_id, user, db)
    audit(db, workspace_id, user, "domain.removed", hostname=domain.hostname)
    db.delete(domain)
    db.commit()


domains_router = APIRouter(prefix="/api/domains", tags=["Espaços"])


@domains_router.get("/allowed", include_in_schema=False)
def domain_allowed(domain: str, db: Session = Depends(get_db)):
    """Consultada pelo Caddy antes de emitir um certificado: só para domínios verificados."""
    found = db.scalar(
        select(models.Domain).where(models.Domain.hostname == domain.lower(), models.Domain.verified_at.is_not(None))
    )
    if found is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Domínio não verificado")
    return {"ok": True}


@router.put("/{workspace_id}/preferences", response_model=schemas.WorkspaceResponse)
def set_preferences(workspace_id: int, payload: schemas.Preferences, user: CurrentUser, db: Session = Depends(get_db)):
    """Preferências só suas neste espaço, como o relatório semanal por e-mail."""
    membership = get_own_membership(workspace_id, user, db)
    membership.weekly_report = payload.weekly_report
    db.commit()
    return _summaries(db, user, workspace_id)[0]
