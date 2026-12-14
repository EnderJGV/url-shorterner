import re
from datetime import date, datetime, timezone
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    EmailStr,
    Field,
    HttpUrl,
    StringConstraints,
    field_validator,
    model_validator,
)

MAX_URL_LENGTH = 2048  # mesmo tamanho da coluna links.original_url
# Rotas do FastAPI e nomes que a aplicação pode vir a usar
RESERVED_ALIASES = {
    "docs", "redoc", "links", "api", "app", "admin", "assets", "static", "login", "logout", "health", "metrics",
}


def _must_fit_column(value: HttpUrl) -> HttpUrl:
    if len(str(value)) > MAX_URL_LENGTH:
        raise ValueError(f"original_url deve ter no máximo {MAX_URL_LENGTH} caracteres")
    return value


def _must_be_future(value: datetime) -> datetime:
    if value <= datetime.now(timezone.utc):
        raise ValueError("expires_at deve ser uma data futura")
    return value


OriginalUrl = Annotated[HttpUrl, AfterValidator(_must_fit_column)]
FutureDate = Annotated[AwareDatetime, AfterValidator(_must_be_future)]
MaxClicks = Annotated[int, Field(gt=0, le=2_147_483_647)]  # limite do INTEGER


# Um e-mail com letras maiúsculas é a mesma conta
Email = Annotated[EmailStr, Field(max_length=254), AfterValidator(str.lower)]


class Login(BaseModel):
    email: Email
    password: str = Field(max_length=128)


class Register(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    email: Email
    password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
    name: str
    email: str
    email_verified: bool
    timezone: str = "America/Sao_Paulo"

    model_config = {"from_attributes": True}


class ForgotPassword(BaseModel):
    email: Email


Token = Annotated[str, StringConstraints(min_length=20, max_length=100)]


class ResetPassword(BaseModel):
    token: Token
    password: str = Field(min_length=8, max_length=128)


class VerifyEmail(BaseModel):
    token: Token


TagName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Tags = Annotated[list[TagName], Field(max_length=20)]
LinkPassword = Annotated[str, Field(min_length=4, max_length=128)]
_HOSTNAME = re.compile(r"^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$")


def _hostname(value: str) -> str:
    value = value.lower().rstrip(".")
    if not _HOSTNAME.match(value):
        raise ValueError("Use só o domínio, como go.exemplo.com.")
    return value


Hostname = Annotated[str, StringConstraints(strip_whitespace=True, max_length=253), AfterValidator(_hostname)]


RULE_VALUES = {
    "device": {"mobile", "tablet", "desktop"},
    "os": {"ios", "android", "windows", "macos", "linux"},
}


class LinkRuleIn(BaseModel):
    """device: mobile, tablet ou desktop. os: ios, android, windows, macos ou linux. country: BR, PT...
    language: pt, en, pt-br... ab: variante com `weight` por cento do tráfego."""

    kind: Literal["device", "os", "country", "language", "ab"]
    value: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None = None
    url: OriginalUrl
    weight: int = Field(default=0, ge=0, le=100)

    @model_validator(mode="after")
    def check_value(self):
        if self.kind == "ab":
            if not 1 <= self.weight <= 100:
                raise ValueError("Use um peso de 1 a 100 nas variantes do teste A/B.")
            self.value = None
            return self
        if not self.value:
            raise ValueError("Informe o valor da regra.")
        self.value = self.value.lower()
        if self.kind == "country":
            if len(self.value) != 2 or not self.value.isalpha():
                raise ValueError("Use o código do país com 2 letras, como BR.")
            self.value = self.value.upper()
        elif self.kind in RULE_VALUES and self.value not in RULE_VALUES[self.kind]:
            raise ValueError(f"Use um destes: {', '.join(sorted(RULE_VALUES[self.kind]))}.")
        self.weight = 0
        return self


def _check_rules(rules: list[LinkRuleIn] | None) -> None:
    if rules and sum(rule.weight for rule in rules if rule.kind == "ab") > 100:
        raise ValueError("Os pesos das variantes A/B somam mais de 100%.")


Rules = Annotated[list[LinkRuleIn], Field(max_length=20)]
RedirectType = Literal[301, 302, 307, 308]


class LinkRuleOut(BaseModel):
    kind: str
    value: str | None
    url: str
    weight: int

    model_config = {"from_attributes": True}


def _starts_before_end(starts_at: datetime | None, expires_at: datetime | None) -> None:
    if starts_at and expires_at and starts_at >= expires_at:
        raise ValueError("O início precisa ser antes da expiração.")


class LinkCreate(BaseModel):
    original_url: OriginalUrl
    custom_alias: str | None = Field(
        default=None, min_length=3, max_length=20, pattern="^[a-zA-Z0-9_-]+$"
    )
    expires_at: FutureDate | None = None
    max_clicks: MaxClicks | None = None
    tags: Tags = []
    password: LinkPassword | None = None
    starts_at: AwareDatetime | None = None
    fallback_url: OriginalUrl | None = None
    # Um domínio verificado do espaço. Vazio: o domínio padrão
    domain: Hostname | None = None
    rules: Rules = []
    og_title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None
    og_description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None
    og_image: OriginalUrl | None = None
    redirect_type: RedirectType = 307

    @model_validator(mode="after")
    def check_dates(self):
        _starts_before_end(self.starts_at, self.expires_at)
        _check_rules(self.rules)
        return self

    # Exemplo fixo para o Swagger não preencher expires_at com a hora atual
    model_config = {
        "json_schema_extra": {
            "examples": [{"original_url": "https://example.com", "custom_alias": "meu-link", "max_clicks": 5}]
        }
    }

    @field_validator("custom_alias")
    @classmethod
    def custom_alias_must_not_be_reserved(cls, value: str | None) -> str | None:
        if value is not None and value.lower() in RESERVED_ALIASES:
            raise ValueError("Esse nome é reservado. Escolha outro.")
        return value


class LinkUpdate(BaseModel):
    """Só os campos enviados mudam. `null` remove a data ou o limite de cliques.

    O código não pode ser trocado: links já compartilhados e QR codes impressos parariam de funcionar.
    """

    # Sem None no tipo: estes campos podem faltar, mas não podem ser apagados
    original_url: OriginalUrl = None
    is_active: bool = None
    tags: Tags = None
    expires_at: FutureDate | None = None
    max_clicks: MaxClicks | None = None
    # null tira a senha
    password: LinkPassword | None = None
    starts_at: AwareDatetime | None = None
    fallback_url: OriginalUrl | None = None
    domain: Hostname | None = None
    rules: Rules = None
    og_title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None
    og_description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None
    og_image: OriginalUrl | None = None
    redirect_type: RedirectType = None

    @model_validator(mode="after")
    def check_dates(self):
        _starts_before_end(self.starts_at, self.expires_at)
        _check_rules(self.rules)
        return self

    model_config = {
        "extra": "forbid",
        "json_schema_extra": {"examples": [{"original_url": "https://example.com/nova-pagina"}]},
    }


class LinkResponse(BaseModel):
    code: str
    original_url: HttpUrl
    expires_at: datetime | None
    max_clicks: int | None
    is_active: bool
    tags: list[str] = []
    has_password: bool = False
    starts_at: datetime | None = None
    fallback_url: str | None = None
    domain: str | None = None
    deleted_at: datetime | None = None
    rules: list[LinkRuleOut] = []
    og_title: str | None = None
    og_description: str | None = None
    og_image: str | None = None
    redirect_type: int = 307

    model_config = {"from_attributes": True}

    @classmethod
    def from_link(cls, link) -> "LinkResponse":
        return cls(
            code=link.code, original_url=link.original_url, expires_at=link.expires_at, max_clicks=link.max_clicks,
            is_active=link.is_active, tags=[tag.name for tag in link.tags], has_password=link.password_hash is not None,
            starts_at=link.starts_at, fallback_url=link.fallback_url,
            domain=link.domain.hostname if link.domain else None, deleted_at=link.deleted_at,
            rules=[LinkRuleOut.model_validate(rule) for rule in link.rules],
            og_title=link.og_title, og_description=link.og_description, og_image=link.og_image,
            redirect_type=link.redirect_type,
        )


class LinkDetails(LinkResponse):
    created_at: datetime
    clicks: int
    status: Literal["active", "paused", "expired", "scheduled"]


class DayClicks(BaseModel):
    date: date
    clicks: int
    visitors: int = Field(default=0, description="Visitantes únicos do dia")


class BrowserClicks(BaseModel):
    browser: str | None
    clicks: int


class SystemClicks(BaseModel):
    system: str | None
    clicks: int


class DeviceClicks(BaseModel):
    device: Literal["mobile", "tablet", "desktop", "bot", "unknown"]
    clicks: int


class HourClicks(BaseModel):
    weekday: int = Field(description="1 é segunda-feira e 7 é domingo")
    hour: int
    clicks: int


class CountryClicks(BaseModel):
    country: str | None
    clicks: int


class RegionClicks(CountryClicks):
    region: str | None


class CityClicks(RegionClicks):
    city: str | None


class SourceClicks(BaseModel):
    source: str | None
    clicks: int


class CampaignClicks(BaseModel):
    campaign: str | None
    clicks: int


class TargetClicks(BaseModel):
    target: str | None
    clicks: int


class Stats(BaseModel):
    """Nas listas, nulo reúne os acessos sem aquela informação."""

    total: int
    period_total: int
    unique_visitors: int = Field(default=0, description="Soma dos visitantes únicos de cada dia do período")
    previous_total: int = Field(
        description="Acessos do período anterior, de mesmo tamanho e até esta mesma hora"
    )
    last_access: datetime | None
    by_day: list[DayClicks]
    by_hour: list[HourClicks] = Field(description="Só os horários com acessos")
    devices: list[DeviceClicks]
    browsers: list[BrowserClicks] = []
    systems: list[SystemClicks] = []
    countries: list[CountryClicks]
    regions: list[RegionClicks]
    cities: list[CityClicks]
    sources: list[SourceClicks]
    campaigns: list[CampaignClicks]
    targets: list[TargetClicks] = Field(description="Destinos servidos: o principal, de regras ou de variantes A/B")


class TopLink(BaseModel):
    code: str
    original_url: str
    clicks: int


class Overview(Stats):
    links_total: int
    links_active: int
    top_links: list[TopLink]


WorkspaceName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class WorkspaceCreate(BaseModel):
    name: WorkspaceName


class WorkspaceUpdate(BaseModel):
    name: WorkspaceName


Role = Literal["owner", "editor", "viewer"]


class MemberResponse(BaseModel):
    user_id: int
    name: str
    email: str
    role: Role


class InviteCreate(BaseModel):
    email: Email
    role: Role = "editor"


class InviteResponse(BaseModel):
    id: int
    email: str
    role: Role
    expires_at: datetime

    model_config = {"from_attributes": True}


class TeamResponse(BaseModel):
    members: list[MemberResponse]
    invites: list[InviteResponse]


class RoleUpdate(BaseModel):
    role: Role


class InvitePreview(BaseModel):
    workspace: str
    invited_by: str | None
    email: str
    role: Role


class InviteAccept(BaseModel):
    token: Token


class WorkspaceResponse(BaseModel):
    id: int
    name: str
    role: Literal["owner", "editor", "viewer"]
    members: int
    links: int
    weekly_report: bool = False


class AuditItem(BaseModel):
    id: int
    action: str
    user_name: str | None
    link_code: str | None
    data: dict
    created_at: datetime


class AuditPage(BaseModel):
    items: list[AuditItem]
    next_before: int | None


class ApiKeyCreate(BaseModel):
    name: WorkspaceName
    role: Literal["editor", "viewer"] = "editor"


class ApiKeyResponse(BaseModel):
    id: int
    name: str
    prefix: str
    role: Role
    created_by: str | None
    created_at: datetime
    last_used_at: datetime | None

    @classmethod
    def from_key(cls, key, creator: str | None) -> "ApiKeyResponse":
        return cls(
            id=key.id, name=key.name, prefix=key.prefix, role=key.role, created_by=creator,
            created_at=key.created_at, last_used_at=key.last_used_at,
        )


class ApiKeyCreated(ApiKeyResponse):
    token: str


WebhookEvent = Literal["link.created", "link.updated", "link.deleted", "click.created", "alert.fired"]


class WebhookCreate(BaseModel):
    url: OriginalUrl
    events: list[WebhookEvent] = Field(min_length=1)


class WebhookUpdate(BaseModel):
    url: OriginalUrl | None = None
    events: list[WebhookEvent] | None = Field(default=None, min_length=1)
    active: bool | None = None


class WebhookResponse(BaseModel):
    id: int
    url: str
    events: list[str]
    active: bool
    failures: int
    created_at: datetime

    model_config = {"from_attributes": True}


class WebhookCreated(WebhookResponse):
    secret: str


class DeliveryResponse(BaseModel):
    id: int
    event: str
    status: Literal["pending", "delivered", "failed"]
    attempts: int
    last_status_code: int | None
    last_error: str | None
    created_at: datetime
    next_attempt_at: datetime

    model_config = {"from_attributes": True}


class TagResponse(BaseModel):
    id: int
    name: str
    color: str
    links: int


TagColor = Literal["gray", "blue", "green", "yellow", "orange", "red", "purple", "pink"]


class TagUpdate(BaseModel):
    name: TagName | None = None
    color: TagColor | None = None


class BulkLinks(BaseModel):
    """Cada item tem os campos de POST /api/links. Itens inválidos não impedem os outros."""

    links: list[dict] = Field(min_length=1, max_length=500)


class BulkResult(BaseModel):
    index: int
    code: str | None = None
    error: str | None = None


class BatchAction(BaseModel):
    codes: list[str] = Field(min_length=1, max_length=500)
    action: Literal["pause", "resume", "delete", "restore", "purge", "add_tag", "remove_tag"]
    tag: TagName | None = None

    @model_validator(mode="after")
    def tag_for_tag_actions(self):
        if self.action in ("add_tag", "remove_tag") and not self.tag:
            raise ValueError("Informe a tag.")
        return self


class BatchResult(BaseModel):
    updated: int


class DomainCreate(BaseModel):
    hostname: Hostname


class DomainResponse(BaseModel):
    id: int
    hostname: str
    verified: bool
    txt_name: str
    txt_value: str
    created_at: datetime


class AlertCreate(BaseModel):
    kind: Literal["clicks_over", "expiring_soon"]
    threshold: int = Field(ge=1, le=2_147_483_647, description="Acessos (clicks_over) ou horas antes de expirar (expiring_soon)")
    channel: Literal["email", "webhook"] = "email"


class AlertResponse(BaseModel):
    id: int
    kind: str
    threshold: int
    channel: str
    created_at: datetime
    fired_at: datetime | None

    model_config = {"from_attributes": True}


class Preferences(BaseModel):
    weekly_report: bool


class AccountUpdate(BaseModel):
    timezone: Annotated[str, StringConstraints(max_length=64)]

    @field_validator("timezone")
    @classmethod
    def known_timezone(cls, value: str) -> str:
        from zoneinfo import ZoneInfo

        try:
            ZoneInfo(value)
        except (KeyError, ValueError, OSError):
            raise ValueError("Fuso horário inválido.")
        return value


class CompareSeries(BaseModel):
    code: str
    total: int
    by_day: list[DayClicks]
