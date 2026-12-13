"""Espaços: cada um tem os próprios links. Uma conta pode participar de vários."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, aliased

from app import models, schemas
from app.auth import CurrentUser
from app.database import get_db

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
        select(models.Workspace, models.Membership.role, members, links)
        .join(models.Membership)
        .where(models.Membership.user_id == user.id)
        .order_by(models.Workspace.id)
    )
    if workspace_id is not None:
        query = query.where(models.Workspace.id == workspace_id)
    return [
        schemas.WorkspaceResponse(id=workspace.id, name=workspace.name, role=role, members=member_count, links=link_count)
        for workspace, role, member_count, link_count in db.execute(query)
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
