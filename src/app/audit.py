"""Registro de atividade: quem criou, editou, pausou ou excluiu links e quem entrou ou saiu do espaço."""
from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from app import models


def _plain(value: Any) -> Any:
    return value.isoformat() if isinstance(value, datetime) else value


def audit(
    db: Session, workspace_id: int, user: models.User | None, action: str, link_code: str | None = None, **data: Any
) -> None:
    """Entra na mesma transação da mudança: se ela falhar, o registro também some."""
    db.add(
        models.AuditEvent(
            workspace_id=workspace_id,
            user_id=user.id if user else None,
            action=action,
            link_code=link_code,
            data={key: _plain(value) for key, value in data.items()},
        )
    )
