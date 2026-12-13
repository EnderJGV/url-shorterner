"""Tabelas. Ao mudar algo aqui, crie a migração: uv run alembic revision --autogenerate -m "o que mudou"."""
from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Index, Integer, String, Table, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)  # sempre em minúsculas
    name: Mapped[str] = mapped_column(String(80))
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    # Vazio até a pessoa abrir o link enviado por e-mail
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Fuso do navegador, para o relatório semanal chegar de manhã
    timezone: Mapped[str] = mapped_column(String(64), default="America/Sao_Paulo", server_default="America/Sao_Paulo")

    @property
    def email_verified(self) -> bool:
        return self.email_verified_at is not None


class UserSession(Base):
    """Login ativo. Guarda só o hash: quem ler o banco não consegue usar a sessão."""

    __tablename__ = "sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class UserToken(Base):
    """Link de uso único enviado por e-mail, para trocar a senha ou confirmar o e-mail. Guarda só o hash."""

    __tablename__ = "user_tokens"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # reset_password ou verify_email
    purpose: Mapped[str] = mapped_column(String(20))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class DailySalt(Base):
    """Sal do dia para o hash dos visitantes. Apagado depois de 2 dias: daí em diante, o hash não pode ser refeito."""

    __tablename__ = "daily_salts"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    salt: Mapped[str] = mapped_column(String(64))


class Alert(Base):
    """Aviso por e-mail ou webhook quando um link passa de N acessos ou está perto de expirar."""

    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(primary_key=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    link_id: Mapped[int] = mapped_column(ForeignKey("links.id", ondelete="CASCADE"), index=True)
    # clicks_over (threshold = acessos) ou expiring_soon (threshold = horas antes de expirar)
    kind: Mapped[str] = mapped_column(String(20))
    threshold: Mapped[int] = mapped_column(Integer)
    # email (para quem criou) ou webhook (evento alert.fired)
    channel: Mapped[str] = mapped_column(String(20))
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    # Cada alerta dispara uma vez. Editar o link (mais cliques, nova data) não o rearma
    fired_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Workspace(Base):
    """Dono dos links. Hoje cada usuário tem o seu; depois poderá ser de uma equipe."""

    __tablename__ = "workspaces"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Membership(Base):
    __tablename__ = "memberships"

    workspace_id: Mapped[int] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    role: Mapped[str] = mapped_column(String(20), default="owner")
    # Resumo dos acessos da semana por e-mail, toda segunda de manhã
    weekly_report: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    last_report_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Invite(Base):
    """Convite para um espaço, enviado por e-mail. Guarda só o hash do link."""

    __tablename__ = "invites"

    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    email: Mapped[str] = mapped_column(String(254))  # sempre em minúsculas
    role: Mapped[str] = mapped_column(String(20))
    invited_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class ApiKey(Base):
    """Chave para usar a API sem login, presa a um espaço. Guarda só o hash; o prefixo identifica a chave na tela."""

    __tablename__ = "api_keys"

    id: Mapped[int] = mapped_column(primary_key=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    prefix: Mapped[str] = mapped_column(String(20))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    # editor ou viewer. Nunca passa do papel atual de quem criou
    role: Mapped[str] = mapped_column(String(20))
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Webhook(Base):
    """Endereço que recebe um POST a cada evento escolhido do espaço."""

    __tablename__ = "webhooks"

    id: Mapped[int] = mapped_column(primary_key=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    url: Mapped[str] = mapped_column(String(2048))
    # Assina cada envio (X-Signature), para quem recebe saber que veio daqui
    secret: Mapped[str] = mapped_column(String(64))
    events: Mapped[list[str]] = mapped_column(JSONB)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    # Entregas seguidas que desistiram. Ao chegar ao limite, o webhook é desativado
    failures: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class WebhookDelivery(Base):
    """Fila de envios: gravada junto com a mudança e entregue pelo worker, com novas tentativas."""

    __tablename__ = "webhook_deliveries"
    __table_args__ = (Index("ix_webhook_deliveries_pending", "next_attempt_at", postgresql_where="status = 'pending'"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    webhook_id: Mapped[int] = mapped_column(ForeignKey("webhooks.id", ondelete="CASCADE"), index=True)
    event: Mapped[str] = mapped_column(String(40))
    payload: Mapped[dict] = mapped_column(JSONB)
    # pending, delivered ou failed
    status: Mapped[str] = mapped_column(String(20), default="pending")
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    last_status_code: Mapped[int | None] = mapped_column(Integer)
    last_error: Mapped[str | None] = mapped_column(String(300))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class AuditEvent(Base):
    """O que cada pessoa fez no espaço. Guarda o código do link, e não a chave, para sobreviver à exclusão."""

    __tablename__ = "audit_events"
    __table_args__ = (Index("ix_audit_events_workspace_id_id", "workspace_id", "id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    action: Mapped[str] = mapped_column(String(40))
    link_code: Mapped[str | None] = mapped_column(String(20))
    data: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Domain(Base):
    """Domínio próprio de um espaço, como go.empresa.com. Só funciona depois de verificado pelo DNS."""

    __tablename__ = "domains"

    id: Mapped[int] = mapped_column(primary_key=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    hostname: Mapped[str] = mapped_column(String(253), unique=True)
    # Valor do registro TXT _url-shortener.<hostname> que prova que o domínio é de quem o cadastrou
    verification_token: Mapped[str] = mapped_column(String(64))
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Tag(Base):
    __tablename__ = "tags"
    __table_args__ = (UniqueConstraint("workspace_id", "name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(40))
    # Uma das cores da paleta da interface, como "blue"
    color: Mapped[str] = mapped_column(String(20), default="gray")


link_tags = Table(
    "link_tags",
    Base.metadata,
    Column("link_id", ForeignKey("links.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True, index=True),
)


class LinkRule(Base):
    """Destino alternativo: por aparelho, sistema, país ou idioma, ou uma variante de teste A/B."""

    __tablename__ = "link_rules"

    id: Mapped[int] = mapped_column(primary_key=True)
    link_id: Mapped[int] = mapped_column(ForeignKey("links.id", ondelete="CASCADE"), index=True)
    # device, os, country, language ou ab
    kind: Mapped[str] = mapped_column(String(20))
    # mobile, ios, BR, pt... Vazio nas variantes A/B
    value: Mapped[str | None] = mapped_column(String(100))
    url: Mapped[str] = mapped_column(String(2048))
    # Só no A/B: porcentagem do tráfego. O destino principal fica com o resto
    weight: Mapped[int] = mapped_column(Integer, default=0)
    position: Mapped[int] = mapped_column(Integer, default=0)


class Link(Base):
    __tablename__ = "links"

    id: Mapped[int] = mapped_column(primary_key=True)
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id"), index=True)
    code: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    original_url: Mapped[str] = mapped_column(String(2048))
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    max_clicks: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Falso quando o link está pausado
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # Total de acessos. Com max_clicks, é somado antes de redirecionar, para o limite ser exato
    click_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    # Na lixeira desde esta data. Some de vez depois de 30 dias
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Senha pedida antes de redirecionar (Argon2)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    # Só começa a redirecionar nesta data
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Para onde vai quem acessa o link pausado, expirado ou antes do início
    fallback_url: Mapped[str | None] = mapped_column(String(2048))
    domain_id: Mapped[int | None] = mapped_column(ForeignKey("domains.id", ondelete="SET NULL"))
    domain: Mapped["Domain | None"] = relationship(lazy="joined")
    tags: Mapped[list["Tag"]] = relationship(secondary=link_tags, lazy="selectin", order_by="Tag.name")
    rules: Mapped[list["LinkRule"]] = relationship(
        lazy="selectin", order_by="LinkRule.position", cascade="all, delete-orphan", passive_deletes=True
    )
    # Prévia para redes sociais. Com og_title, robôs de prévia recebem estas meta tags em vez do redirecionamento
    og_title: Mapped[str | None] = mapped_column(String(200))
    og_description: Mapped[str | None] = mapped_column(String(500))
    og_image: Mapped[str | None] = mapped_column(String(2048))
    # 301 e 308 ficam guardados no navegador: trocar o destino depois pode não ter efeito para quem já acessou
    redirect_type: Mapped[int] = mapped_column(Integer, default=307, server_default="307")
    # passive_deletes: o banco apaga os cliques, sem carregar todos na memória
    clicks: Mapped[list["ClickLog"]] = relationship(
        back_populates="link", cascade="all, delete-orphan", passive_deletes=True
    )


class ClickLog(Base):
    __tablename__ = "click_logs"
    __table_args__ = (Index("ix_click_logs_link_id_accessed_at", "link_id", "accessed_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    link_id: Mapped[int] = mapped_column(ForeignKey("links.id", ondelete="CASCADE"))
    accessed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    user_agent: Mapped[str] = mapped_column(String(512))
    # Região aproximada. O IP nunca é gravado
    country: Mapped[str | None] = mapped_column(String(2))
    region: Mapped[str | None] = mapped_column(String(100))
    city: Mapped[str | None] = mapped_column(String(100))
    # Rede, site ou utm_source, já com o nome usado nos gráficos
    source: Mapped[str | None] = mapped_column(String(100))
    utm_source: Mapped[str | None] = mapped_column(String(100))
    utm_medium: Mapped[str | None] = mapped_column(String(100))
    utm_campaign: Mapped[str | None] = mapped_column(String(100))
    # Destino servido: o principal, o de uma regra ou o de uma variante A/B
    target_url: Mapped[str | None] = mapped_column(String(2048))
    # Identifica a mesma pessoa no mesmo dia, sem guardar o IP: hash com um sal que é apagado depois
    visitor_hash: Mapped[str | None] = mapped_column(String(64))

    link: Mapped["Link"] = relationship(back_populates="clicks")


class RateLimit(Base):
    """Tentativas recentes por chave, como "login:<ip>". UNLOGGED: mais rápida, e perder a contagem numa queda não importa."""

    __tablename__ = "rate_limits"
    __table_args__ = {"prefixes": ["UNLOGGED"]}

    key: Mapped[str] = mapped_column(String(300), primary_key=True)
    window_start: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    count: Mapped[int] = mapped_column(Integer)
