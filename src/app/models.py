"""Tabelas. Ao mudar algo aqui, crie a migração: uv run alembic revision --autogenerate -m "o que mudou"."""
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Link(Base):
    __tablename__ = "links"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    original_url: Mapped[str] = mapped_column(String(2048))
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    max_clicks: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Falso quando o link está pausado
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    # passive_deletes: o banco apaga os cliques, sem carregar todos na memória
    clicks: Mapped[list["ClickLog"]] = relationship(
        back_populates="link", cascade="all, delete-orphan", passive_deletes=True
    )


class ClickLog(Base):
    __tablename__ = "click_logs"
    __table_args__ = (Index("ix_click_logs_link_id_accessed_at", "link_id", "accessed_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    link_id: Mapped[int] = mapped_column(ForeignKey("links.id", ondelete="CASCADE"))
    accessed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    user_agent: Mapped[str] = mapped_column(String(512))

    link: Mapped["Link"] = relationship(back_populates="clicks")
