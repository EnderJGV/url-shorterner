"""Criar, listar, editar, excluir e organizar links: tags, lixeira, criação em massa e ações em lote."""
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import ValidationError
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas, utils
from app.audit import audit
from app.auth import ApiUser, EditableWorkspaceId, WorkspaceId, hash_password
from app.database import get_db
from app.safety import check_destination
from app.services import get_all_details, get_link_or_404, to_details
from app.webhooks import emit, link_payload

router = APIRouter(prefix="/api", tags=["Links"])


def _tags(db: Session, workspace_id: int, names: list[str]) -> list[models.Tag]:
    """As tags pelo nome, criando as que ainda não existem no espaço."""
    wanted = list(dict.fromkeys(names))  # sem repetir, na ordem
    found = {tag.name: tag for tag in db.scalars(
        select(models.Tag).where(models.Tag.workspace_id == workspace_id, models.Tag.name.in_(wanted))
    )}
    for name in wanted:
        if name not in found:
            found[name] = models.Tag(workspace_id=workspace_id, name=name)
            db.add(found[name])
    return [found[name] for name in wanted]


def _domain(db: Session, workspace_id: int, hostname: str | None) -> models.Domain | None:
    if hostname is None:
        return None
    domain = db.scalar(
        select(models.Domain).where(models.Domain.workspace_id == workspace_id, models.Domain.hostname == hostname)
    )
    if domain is None or domain.verified_at is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=[{"loc": ["body", "domain"], "type": "value_error", "msg": "Value error, Use um domínio verificado deste espaço."}],
        )
    return domain


def _rules(rules: list[schemas.LinkRuleIn], request: Request) -> list[models.LinkRule]:
    for rule in rules:
        check_destination(str(rule.url), request)
    return [
        models.LinkRule(kind=rule.kind, value=rule.value, url=str(rule.url), weight=rule.weight, position=position)
        for position, rule in enumerate(rules)
    ]


def build_link(db: Session, workspace_id: int, payload: schemas.LinkCreate, request: Request) -> models.Link:
    check_destination(str(payload.original_url), request)
    if payload.fallback_url:
        check_destination(str(payload.fallback_url), request)
    return models.Link(
        workspace_id=workspace_id,
        code=payload.custom_alias or utils.generate_short_code(),
        original_url=str(payload.original_url),
        expires_at=payload.expires_at,
        max_clicks=payload.max_clicks,
        starts_at=payload.starts_at,
        fallback_url=str(payload.fallback_url) if payload.fallback_url else None,
        password_hash=hash_password(payload.password) if payload.password else None,
        domain=_domain(db, workspace_id, payload.domain),
        tags=_tags(db, workspace_id, payload.tags),
        rules=_rules(payload.rules, request),
        og_title=payload.og_title or None,
        og_description=payload.og_description or None,
        og_image=str(payload.og_image) if payload.og_image else None,
        redirect_type=payload.redirect_type,
    )


def _created(db: Session, link: models.Link, workspace_id: int, user: models.User) -> None:
    audit(db, workspace_id, user, "link.created", link.code, original_url=link.original_url)
    emit(db, workspace_id, "link.created", link_payload(link))


CODE_IN_USE = HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Código já está em uso")


@router.post("/links", response_model=schemas.LinkResponse, status_code=status.HTTP_201_CREATED)
def create_link(
    payload: schemas.LinkCreate,
    request: Request,
    workspace_id: EditableWorkspaceId,
    user: ApiUser,
    db: Session = Depends(get_db),
):
    link = build_link(db, workspace_id, payload, request)
    db.add(link)
    try:
        db.flush()  # o índice único de links.code evita duplicatas mesmo com requisições simultâneas
    except IntegrityError:
        db.rollback()
        raise CODE_IN_USE
    _created(db, link, workspace_id, user)
    db.commit()
    return schemas.LinkResponse.from_link(link)


@router.post("/links/bulk", response_model=list[schemas.BulkResult])
def create_links_in_bulk(
    payload: schemas.BulkLinks,
    request: Request,
    workspace_id: EditableWorkspaceId,
    user: ApiUser,
    db: Session = Depends(get_db),
):
    """Cria até 500 links. Cada item é validado sozinho: os inválidos voltam com o erro, e os outros são criados."""
    results = []
    for index, item in enumerate(payload.links):
        try:
            data = schemas.LinkCreate.model_validate(item)
            with db.begin_nested():
                link = build_link(db, workspace_id, data, request)
                db.add(link)
                db.flush()
                _created(db, link, workspace_id, user)
            results.append(schemas.BulkResult(index=index, code=link.code))
        except ValidationError as error:
            first = error.errors()[0]
            field = ".".join(str(part) for part in first["loc"])
            results.append(schemas.BulkResult(index=index, error=f"{field}: {first['msg'].removeprefix('Value error, ')}"))
        except IntegrityError:
            results.append(schemas.BulkResult(index=index, error="Código já está em uso"))
        except HTTPException as error:
            detail = error.detail
            message = detail[0]["msg"].removeprefix("Value error, ") if isinstance(detail, list) else str(detail)
            results.append(schemas.BulkResult(index=index, error=message))
    db.commit()
    return results


@router.get("/links", response_model=list[schemas.LinkDetails])
def list_links(
    workspace_id: WorkspaceId,
    db: Session = Depends(get_db),
    trash: Annotated[bool, Query(description="Só os links da lixeira")] = False,
    tag: Annotated[str | None, Query(description="Só os links com esta tag")] = None,
):
    """Lista os links do espaço, do mais novo para o mais antigo."""
    return get_all_details(db, workspace_id, trash=trash, tag=tag)


@router.get("/links/{code}", response_model=schemas.LinkDetails)
def get_link(code: str, workspace_id: WorkspaceId, db: Session = Depends(get_db)):
    """Mostra o estado do link sem contar como acesso."""
    return to_details(get_link_or_404(code, db, workspace_id))


@router.patch("/links/{code}", response_model=schemas.LinkDetails)
def update_link(
    code: str,
    payload: schemas.LinkUpdate,
    request: Request,
    workspace_id: EditableWorkspaceId,
    user: ApiUser,
    db: Session = Depends(get_db),
):
    """Altera só os campos enviados. Com `is_active: false`, o link fica pausado."""
    link = get_link_or_404(code, db, workspace_id)
    changes = payload.model_dump(exclude_unset=True)
    for field in ("original_url", "fallback_url", "og_image"):
        if changes.get(field) is not None:
            changes[field] = str(changes[field])
            if field != "og_image":
                check_destination(changes[field], request)
    if "starts_at" in changes or "expires_at" in changes:
        starts = changes.get("starts_at", link.starts_at)
        ends = changes.get("expires_at", link.expires_at)
        if starts and ends and starts >= ends:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="O início precisa ser antes da expiração.")

    changed: dict = {}
    if "password" in changes:
        password = changes.pop("password")
        link.password_hash = hash_password(password) if password else None
        changed["password"] = "definida" if password else "removida"
    if "tags" in changes:
        names = changes.pop("tags")
        if names != [tag.name for tag in link.tags]:
            link.tags = _tags(db, workspace_id, names)
            changed["tags"] = names
    if "rules" in changes:
        changes.pop("rules")
        link.rules = _rules(payload.rules or [], request)
        changed["rules"] = len(link.rules)
    for field in ("og_title", "og_description"):
        if field in changes and not changes[field]:
            changes[field] = None
    if "domain" in changes:
        domain = _domain(db, workspace_id, changes.pop("domain"))
        if domain != link.domain:
            link.domain = domain
            changed["domain"] = domain.hostname if domain else None
    for field, value in changes.items():
        if getattr(link, field) != value:
            setattr(link, field, value)
            changed[field] = value

    if set(changed) == {"is_active"}:
        audit(db, workspace_id, user, "link.resumed" if link.is_active else "link.paused", link.code)
    elif changed:
        audit(db, workspace_id, user, "link.updated", link.code, **changed)
    if changed:
        emit(db, workspace_id, "link.updated", {**link_payload(link), "changed": sorted(changed)})
    db.commit()
    return to_details(link)


def _trash(db: Session, link: models.Link, workspace_id: int, user: models.User) -> None:
    link.deleted_at = datetime.now(timezone.utc)
    audit(db, workspace_id, user, "link.deleted", link.code, original_url=link.original_url)
    emit(db, workspace_id, "link.deleted", link_payload(link))


def _restore(db: Session, link: models.Link, workspace_id: int, user: models.User) -> None:
    link.deleted_at = None
    audit(db, workspace_id, user, "link.restored", link.code)


def _purge(db: Session, link: models.Link, workspace_id: int, user: models.User) -> None:
    audit(db, workspace_id, user, "link.purged", link.code)
    db.delete(link)


@router.delete("/links/{code}", status_code=status.HTTP_204_NO_CONTENT)
def delete_link(
    code: str,
    workspace_id: EditableWorkspaceId,
    user: ApiUser,
    db: Session = Depends(get_db),
    permanent: Annotated[bool, Query(description="Exclui de vez um link que já está na lixeira")] = False,
):
    """Manda o link para a lixeira, onde fica 30 dias. Com permanent=true, apaga de vez um link da lixeira."""
    if permanent:
        _purge(db, get_link_or_404(code, db, workspace_id, deleted=True), workspace_id, user)
    else:
        _trash(db, get_link_or_404(code, db, workspace_id), workspace_id, user)
    db.commit()


@router.post("/links/{code}/restore", response_model=schemas.LinkDetails)
def restore_link(code: str, workspace_id: EditableWorkspaceId, user: ApiUser, db: Session = Depends(get_db)):
    """Tira o link da lixeira. Ele volta com o mesmo código e os acessos de antes."""
    link = get_link_or_404(code, db, workspace_id, deleted=True)
    _restore(db, link, workspace_id, user)
    db.commit()
    return to_details(link)


@router.post("/links/batch", response_model=schemas.BatchResult)
def batch(payload: schemas.BatchAction, workspace_id: EditableWorkspaceId, user: ApiUser, db: Session = Depends(get_db)):
    """A mesma ação em vários links. Códigos que não existem no espaço são ignorados."""
    in_trash = payload.action in ("restore", "purge")
    links = db.scalars(
        select(models.Link).where(
            models.Link.workspace_id == workspace_id,
            models.Link.code.in_(payload.codes),
            models.Link.deleted_at.is_not(None) if in_trash else models.Link.deleted_at.is_(None),
        )
    ).all()
    tag = _tags(db, workspace_id, [payload.tag])[0] if payload.tag else None
    for link in links:
        match payload.action:
            case "pause" | "resume":
                active = payload.action == "resume"
                if link.is_active != active:
                    link.is_active = active
                    audit(db, workspace_id, user, "link.resumed" if active else "link.paused", link.code)
                    emit(db, workspace_id, "link.updated", {**link_payload(link), "changed": ["is_active"]})
            case "delete":
                _trash(db, link, workspace_id, user)
            case "restore":
                _restore(db, link, workspace_id, user)
            case "purge":
                _purge(db, link, workspace_id, user)
            case "add_tag" if tag not in link.tags:
                link.tags.append(tag)
            case "remove_tag" if tag in link.tags:
                link.tags.remove(tag)
    db.commit()
    return schemas.BatchResult(updated=len(links))


# ---- Tags ----


def _own_tag(tag_id: int, workspace_id: int, db: Session) -> models.Tag:
    tag = db.scalar(select(models.Tag).where(models.Tag.id == tag_id, models.Tag.workspace_id == workspace_id))
    if tag is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tag não encontrada")
    return tag


def _tag_response(db: Session, tag: models.Tag) -> schemas.TagResponse:
    count = db.scalar(
        select(func.count())
        .select_from(models.link_tags)
        .join(models.Link, models.Link.id == models.link_tags.c.link_id)
        .where(models.link_tags.c.tag_id == tag.id, models.Link.deleted_at.is_(None))
    )
    return schemas.TagResponse(id=tag.id, name=tag.name, color=tag.color, links=count)


@router.get("/tags", response_model=list[schemas.TagResponse])
def list_tags(workspace_id: WorkspaceId, db: Session = Depends(get_db)):
    """As tags do espaço, com quantos links cada uma tem."""
    tags = db.scalars(select(models.Tag).where(models.Tag.workspace_id == workspace_id).order_by(models.Tag.name))
    return [_tag_response(db, tag) for tag in tags]


@router.patch("/tags/{tag_id}", response_model=schemas.TagResponse)
def update_tag(tag_id: int, payload: schemas.TagUpdate, workspace_id: EditableWorkspaceId, db: Session = Depends(get_db)):
    tag = _own_tag(tag_id, workspace_id, db)
    for field, value in payload.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(tag, field, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Já existe uma tag com esse nome.")
    return _tag_response(db, tag)


@router.delete("/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tag(tag_id: int, workspace_id: EditableWorkspaceId, db: Session = Depends(get_db)):
    """Tira a tag de todos os links. Os links continuam."""
    db.execute(delete(models.Tag).where(models.Tag.id == _own_tag(tag_id, workspace_id, db).id))
    db.commit()


# ---- Alertas ----


@router.get("/links/{code}/alerts", response_model=list[schemas.AlertResponse])
def list_alerts(code: str, workspace_id: WorkspaceId, db: Session = Depends(get_db)):
    link = get_link_or_404(code, db, workspace_id)
    return db.scalars(select(models.Alert).where(models.Alert.link_id == link.id).order_by(models.Alert.id)).all()


@router.post("/links/{code}/alerts", response_model=schemas.AlertResponse, status_code=status.HTTP_201_CREATED)
def create_alert(
    code: str, payload: schemas.AlertCreate, workspace_id: EditableWorkspaceId, user: ApiUser, db: Session = Depends(get_db)
):
    """O worker confere a cada 5 minutos. Cada alerta avisa uma única vez."""
    link = get_link_or_404(code, db, workspace_id)
    alert = models.Alert(workspace_id=workspace_id, link_id=link.id, created_by=user.id, **payload.model_dump())
    db.add(alert)
    db.commit()
    return alert


@router.delete("/alerts/{alert_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_alert(alert_id: int, workspace_id: EditableWorkspaceId, db: Session = Depends(get_db)):
    deleted = db.execute(delete(models.Alert).where(models.Alert.id == alert_id, models.Alert.workspace_id == workspace_id))
    if deleted.rowcount == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alerta não encontrado")
    db.commit()
